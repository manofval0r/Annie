import { describe, expect, it } from "vitest";
import {
  buildCaldavEventIcs,
  parseCaldavMultiStatus,
  parseIcsEvents,
  validateCaldavUrl,
} from "../../src/tools/caldav.js";

describe("Round 44: iCloud / CalDAV Sync", () => {
  it("blocks non-HTTPS and private SSRF targets", () => {
    expect(validateCaldavUrl("http://caldav.icloud.com").ok).toBe(false);
    expect(validateCaldavUrl("https://127.0.0.1/cal").ok).toBe(false);
    expect(validateCaldavUrl("https://caldav.icloud.com").ok).toBe(true);
  });

  it("parses 207 Multi-Status XML with CDATA and escaped ETags, and extracts VEVENTs", () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>/123/calendars/home/evt-1.ics</d:href>
    <d:propstat>
      <d:prop>
        <d:getetag>&quot;etag-99&quot;</d:getetag>
        <c:calendar-data><![CDATA[BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:evt-1
DTSTART:20261215T100000Z
DTEND:20261215T110000Z
SUMMARY:Dentist Appointment
LOCATION:Victoria Island
END:VEVENT
END:VCALENDAR]]></c:calendar-data>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`;

    const entries = parseCaldavMultiStatus(xml);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.etag).toBe("etag-99");
    expect(entries[0]?.calendarData).toContain("BEGIN:VEVENT");

    const events = parseIcsEvents(entries[0]!.calendarData!);
    expect(events).toEqual([
      {
        uid: "evt-1",
        title: "Dentist Appointment",
        start: "2026-12-15T10:00:00Z",
        end: "2026-12-15T11:00:00Z",
        location: "Victoria Island",
      },
    ]);
  });

  it("builds valid RFC 5545 VCALENDAR/VEVENT payloads", () => {
    const ics = buildCaldavEventIcs({
      uid: "rem-123",
      title: "Team Sync",
      startIso: "2026-12-15T14:00:00Z",
      location: "Lagos",
    });
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("UID:rem-123");
    expect(ics).toContain("DTSTART:20261215T140000Z");
    expect(ics).toContain("SUMMARY:Team Sync");
    expect(ics).toContain("LOCATION:Lagos");
  });
});
