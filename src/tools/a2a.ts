import { randomUUID } from "node:crypto";
import { isPrivateHost } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";

export interface A2AAgentCard {
  name: string;
  description: string;
  version: string;
  supportedInterfaces: Array<{
    url: string;
    protocolBinding: "JSON-RPC-HTTP";
    protocolVersion: "1.0";
  }>;
  capabilities: {
    streaming: boolean;
    pushNotifications: boolean;
  };
  defaultInputModes: string[];
  defaultOutputModes: string[];
  skills: Array<{
    id: string;
    name: string;
    description: string;
    tags: string[];
    examples: string[];
  }>;
}

export interface A2ATranscriptStep {
  from: string;
  to: string;
  step: string;
  text: string;
}

export interface SeatCell {
  id: string;
  row: string;
  col: number;
  status: "available" | "held" | "taken";
}

export interface A2ANegotiationResult {
  bookingId: string;
  venueType: "restaurant" | "cinema" | "external";
  agentName: string;
  agentUrl: string;
  venueName: string;
  slotLabel: string;
  seatsOrParty: string;
  slots?: string[];
  seatGrid?: SeatCell[];
  conflictNote?: string;
  transcript: A2ATranscriptStep[];
  externalReply?: string;
}

export function buildAnnieAgentCard(origin: string): A2AAgentCard {
  const base = origin.replace(/\/+$/, "");
  return {
    name: "Annie Life Admin Agent",
    description:
      "Personal Life Admin agent supporting privacy-preserving calendar free/busy negotiation, meeting scheduling, and multi-agent booking.",
    version: "1.0.0",
    supportedInterfaces: [
      { url: `${base}/a2a`, protocolBinding: "JSON-RPC-HTTP", protocolVersion: "1.0" },
    ],
    capabilities: { streaming: false, pushNotifications: false },
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["application/json", "text/plain"],
    skills: [
      {
        id: "availability_check",
        name: "Check Free/Busy Availability",
        description: "Checks user calendar free/busy windows without exposing private event titles.",
        tags: ["calendar", "scheduling", "life-admin"],
        examples: ["Is the user free Friday at 8:00 PM?"],
      },
      {
        id: "propose_plan",
        name: "Propose Meeting or Dinner",
        description: "Receives an A2A plan proposal and queues a policy-gated user approval.",
        tags: ["negotiation", "a2a", "booking"],
        examples: ["Propose dinner at Osteria Roma Friday 8:45 PM for 2."],
      },
    ],
  };
}

export function buildRestaurantAgentCard(origin: string): A2AAgentCard {
  const base = origin.replace(/\/+$/, "");
  return {
    name: "Osteria Bistro Concierge Agent",
    description: "Live A2A v1.0 restaurant reservation agent for table availability, slot negotiation, and temporary holds.",
    version: "1.0.0",
    supportedInterfaces: [
      { url: `${base}/a2a/restaurant`, protocolBinding: "JSON-RPC-HTTP", protocolVersion: "1.0" },
    ],
    capabilities: { streaming: false, pushNotifications: false },
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["application/json"],
    skills: [
      {
        id: "table_negotiation",
        name: "Negotiate Restaurant Table",
        description: "Returns available evening dining slots and places a 10-minute hold.",
        tags: ["restaurant", "dining", "reservations"],
        examples: ["Table for 2 tonight around 8pm"],
      },
    ],
  };
}

export function buildCinemaAgentCard(origin: string): A2AAgentCard {
  const base = origin.replace(/\/+$/, "");
  return {
    name: "Grand Cinema Box-Office Agent",
    description: "Live A2A v1.0 cinema agent for showtime lookup, live seat map inspection, and seat holds.",
    version: "1.0.0",
    supportedInterfaces: [
      { url: `${base}/a2a/cinema`, protocolBinding: "JSON-RPC-HTTP", protocolVersion: "1.0" },
    ],
    capabilities: { streaming: false, pushNotifications: false },
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["application/json"],
    skills: [
      {
        id: "seat_availability",
        name: "Check Showtimes & Hold Seats",
        description: "Returns live seat grid availability and holds adjacent center seats.",
        tags: ["cinema", "movies", "tickets", "seats"],
        examples: ["2 center seats for Dune tonight at 8pm"],
      },
    ],
  };
}

function extractTextFromA2AParams(params: any): string {
  const parts = params?.message?.parts;
  if (Array.isArray(parts)) {
    const texts = parts
      .filter((p: any) => p && typeof p.text === "string")
      .map((p: any) => p.text.trim());
    if (texts.length > 0) return texts.join(" ");
  }
  if (typeof params?.text === "string") return params.text;
  return "";
}

export function buildSeatGrid(takenSeats: Set<string>, heldSeats: Set<string>): SeatCell[] {
  const rows = ["E", "F", "G"];
  const cells: SeatCell[] = [];
  for (const row of rows) {
    for (let col = 1; col <= 8; col++) {
      const id = `${row}${col}`;
      const status = heldSeats.has(id) ? "held" : takenSeats.has(id) ? "taken" : "available";
      cells.push({ id, row, col, status });
    }
  }
  return cells;
}

export function handleRestaurantA2ARpc(
  body: any,
  takenSlots: string[]
): { jsonrpc: "2.0"; id: unknown; result?: unknown; error?: { code: number; message: string } } {
  const id = body?.id ?? 1;
  if (body?.method !== "message/send" && body?.method !== "tasks/send") {
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unsupported A2A method: ${body?.method}` } };
  }
  const text = sanitiseExternalData(extractTextFromA2AParams(body?.params)).clean;
  const partyMatch = text.match(/\b(?:for|party\s+of)\s+(\d{1,2})\b/i);
  const party = Math.min(12, Math.max(1, Number(partyMatch?.[1] ?? 2)));
  const allSlots = ["7:15 PM", "8:00 PM", "8:45 PM", "9:15 PM"];
  const taken = new Set(takenSlots.map((s) => s.toLowerCase()));
  const openSlots = allSlots.filter((s) => !taken.has(s.toLowerCase()));
  const chosen = openSlots[0] ?? "9:30 PM";

  return {
    jsonrpc: "2.0",
    id,
    result: {
      id: `task-${randomUUID().slice(0, 8)}`,
      status: { state: "completed", timestamp: new Date().toISOString() },
      artifacts: [
        {
          artifactId: `art-${randomUUID().slice(0, 6)}`,
          mimeType: "application/json",
          data: {
            venue: "Osteria Bistro",
            partySize: party,
            availableSlots: openSlots.length > 0 ? openSlots : ["9:30 PM"],
            recommendedSlot: chosen,
            holdMinutes: 10,
          },
        },
      ],
    },
  };
}

export function handleCinemaA2ARpc(
  body: any,
  takenSeatIds: string[]
): { jsonrpc: "2.0"; id: unknown; result?: unknown; error?: { code: number; message: string } } {
  const id = body?.id ?? 1;
  if (body?.method !== "message/send" && body?.method !== "tasks/send") {
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unsupported A2A method: ${body?.method}` } };
  }
  const text = sanitiseExternalData(extractTextFromA2AParams(body?.params)).clean;
  const countMatch =
    text.match(/\b(\d)\s*(?:tickets?|seats?)\b/i) ??
    text.match(/\b(one|two|three|four)\s*(?:tickets?|seats?)\b/i) ??
    text.match(/\bfor\s+(\d)\b/i);
  const wordMap: Record<string, number> = { one: 1, two: 2, three: 3, four: 4 };
  const rawCount = countMatch?.[1]?.toLowerCase();
  const count = Math.min(4, Math.max(1, rawCount ? (wordMap[rawCount] ?? Number(rawCount)) : 2));

  // Baseline realistic theater occupancy + any D1 booked seats
  const taken = new Set<string>(["E3", "E4", "E5", "F3", "F6", "G2", "G7", ...takenSeatIds]);
  const preferredOrder = ["F4", "F5", "G4", "G5", "F2", "F7", "E6", "E7", "G3", "G6", "E1", "E2", "F1", "F8", "G1", "G8"];
  const picked: string[] = [];
  for (const seat of preferredOrder) {
    if (!taken.has(seat) && picked.length < count) picked.push(seat);
  }
  const heldSet = new Set(picked);
  const seatGrid = buildSeatGrid(taken, heldSet);

  return {
    jsonrpc: "2.0",
    id,
    result: {
      id: `task-${randomUUID().slice(0, 8)}`,
      status: { state: "completed", timestamp: new Date().toISOString() },
      artifacts: [
        {
          artifactId: `art-${randomUUID().slice(0, 6)}`,
          mimeType: "application/json",
          data: {
            venue: "Grand Cinema IMAX",
            showtimes: ["7:00 PM", "8:30 PM", "10:15 PM"],
            recommendedShowtime: "8:30 PM",
            heldSeats: picked,
            seatGrid,
            holdMinutes: 10,
          },
        },
      ],
    },
  };
}

export async function runA2ANegotiation(options: {
  prompt: string;
  origin: string;
  externalAgentUrl?: string;
  busyHours?: number[];
  existingRestaurantSlots?: string[];
  existingCinemaSeats?: string[];
  signal?: AbortSignal;
}): Promise<A2ANegotiationResult> {
  const bookingId = `a2a-${randomUUID().slice(0, 8)}`;
  const transcript: A2ATranscriptStep[] = [];
  const lower = options.prompt.toLowerCase();

  // Case 1: External third-party A2A URL (real HTTPS discovery + JSON-RPC message/send)
  if (options.externalAgentUrl) {
    const parsed = new URL(options.externalAgentUrl);
    if (parsed.protocol !== "https:" || isPrivateHost(parsed.hostname)) {
      throw new Error(`Blocked unsafe A2A agent URL: ${parsed.hostname}`);
    }
    const base = `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
    const cardUrl = base.endsWith("agent.json") ? base : `${parsed.origin}/.well-known/agent.json`;

    transcript.push({
      from: "Annie",
      to: parsed.hostname,
      step: "Discovery",
      text: `GET ${cardUrl}`,
    });

    let agentName = parsed.hostname;
    let rpcEndpoint = base.endsWith("agent.json") ? `${parsed.origin}/a2a` : base;
    try {
      const cardRes = await fetch(cardUrl, { signal: options.signal ?? AbortSignal.timeout(8_000), redirect: "manual" });
      if (cardRes.ok) {
        const card = (await cardRes.json()) as Partial<A2AAgentCard>;
        if (card.name) agentName = sanitiseExternalData(card.name).clean.slice(0, 80);
        const ifaceUrl = card.supportedInterfaces?.[0]?.url;
        if (ifaceUrl) {
          const u = new URL(ifaceUrl);
          if (u.protocol === "https:" && !isPrivateHost(u.hostname)) rpcEndpoint = ifaceUrl;
        }
      }
    } catch {
      // Proceed directly to provided RPC endpoint if card is not hosted at /.well-known/agent.json
    }

    transcript.push({
      from: "Annie",
      to: agentName,
      step: "A2A message/send",
      text: options.prompt.slice(0, 200),
    });

    const rpcRes = await fetch(rpcEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "A2A-Version": "1.0" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: bookingId,
        method: "message/send",
        params: {
          message: {
            role: "user",
            messageId: `msg-${randomUUID().slice(0, 8)}`,
            parts: [{ kind: "text", text: options.prompt }],
          },
        },
      }),
      signal: options.signal ?? AbortSignal.timeout(10_000),
      redirect: "manual",
    });
    if (!rpcRes.ok) throw new Error(`Remote A2A agent returned HTTP ${rpcRes.status}`);
    const rpcJson = (await rpcRes.json()) as any;
    const rawReply = JSON.stringify(rpcJson?.result?.artifacts?.[0]?.data ?? rpcJson?.result ?? rpcJson).slice(0, 600);
    const cleanReply = sanitiseExternalData(rawReply).clean;

    transcript.push({
      from: agentName,
      to: "Annie",
      step: "A2A Response",
      text: cleanReply.slice(0, 240),
    });

    return {
      bookingId,
      venueType: "external",
      agentName,
      agentUrl: rpcEndpoint,
      venueName: agentName,
      slotLabel: "A2A Task Completed",
      seatsOrParty: "External Agent",
      transcript,
      externalReply: cleanReply,
    };
  }

  // Case 2: Cinema Box-Office A2A Negotiation
  const isCinema = /\b(movie|cinema|theater|theatre|ticket|tickets|seat|seats|showtime|film|imax)\b/i.test(lower);
  if (isCinema) {
    const card = buildCinemaAgentCard(options.origin);
    const agentUrl = card.supportedInterfaces[0].url;
    const movieMatch = options.prompt.match(
      /(?:for|to|watch|see)\s+["']?([A-Za-z0-9:'-]+(?:\s+[A-Za-z0-9:'-]+){0,3}?)["']?(?=\s+(?:at|tonight|tomorrow|on|and|are|is|do|can|hold|book|tickets?|seats?|what|near|theat)\b|[?.!]|$)/i
    );
    const movieName = movieMatch?.[1]?.trim() || "Tonight's Feature";

    transcript.push({
      from: "Annie",
      to: card.name,
      step: "A2A Discovery",
      text: `Discovered ${card.name} via /.well-known/agent.json (skill: seat_availability)`,
    });
    transcript.push({
      from: "Annie",
      to: card.name,
      step: "JSON-RPC message/send",
      text: `Check available seats for "${movieName}" (${options.prompt.slice(0, 120)})`,
    });

    const rpcResp = handleCinemaA2ARpc(
      { jsonrpc: "2.0", id: bookingId, method: "message/send", params: { text: options.prompt } },
      options.existingCinemaSeats ?? []
    );
    const data = (rpcResp.result as any).artifacts[0].data as {
      venue: string;
      showtimes: string[];
      recommendedShowtime: string;
      heldSeats: string[];
      seatGrid: SeatCell[];
    };

    const busy = new Set(options.busyHours ?? []);
    let chosenTime = data.recommendedShowtime;
    let conflictNote: string | undefined;
    if (busy.has(20)) {
      chosenTime = "10:15 PM";
      conflictNote = "Skipped 8:30 PM due to a conflict on your calendar; negotiated 10:15 PM instead.";
    }

    transcript.push({
      from: card.name,
      to: "Annie",
      step: "Seat Map & Offer",
      text: `Showtimes: ${data.showtimes.join(", ")}. Best open center seats: ${data.heldSeats.join(", ")}.`,
    });
    transcript.push({
      from: "Annie",
      to: card.name,
      step: "Calendar Cross-Check",
      text: conflictNote ?? `Calendar clear at ${chosenTime}. Requesting 10-min hold on seats ${data.heldSeats.join(", ")}.`,
    });
    transcript.push({
      from: card.name,
      to: "Annie",
      step: "Temporary Hold",
      text: `Held ${data.heldSeats.join(", ")} for ${movieName} at ${chosenTime}. Awaiting user YES approval.`,
    });

    return {
      bookingId,
      venueType: "cinema",
      agentName: card.name,
      agentUrl,
      venueName: `${data.venue} — ${movieName}`,
      slotLabel: chosenTime,
      seatsOrParty: data.heldSeats.length > 0 ? `Seats ${data.heldSeats.join(", ")}` : "Best available seats",
      slots: data.showtimes,
      seatGrid: data.seatGrid,
      conflictNote,
      transcript,
    };
  }

  // Case 3: Restaurant Concierge A2A Negotiation
  const card = buildRestaurantAgentCard(options.origin);
  const agentUrl = card.supportedInterfaces[0].url;
  const venueMatch = options.prompt.match(/\b(?:at|for)\s+([A-Z][A-Za-z0-9' -]{2,32})/);
  const venueName = venueMatch?.[1]?.trim() || "Osteria Bistro";

  transcript.push({
    from: "Annie",
    to: card.name,
    step: "A2A Discovery",
    text: `Discovered ${card.name} via /.well-known/agent.json (skill: table_negotiation)`,
  });
  transcript.push({
    from: "Annie",
    to: card.name,
    step: "JSON-RPC message/send",
    text: `Requesting table availability at ${venueName}: "${options.prompt.slice(0, 120)}"`,
  });

  const rpcResp = handleRestaurantA2ARpc(
    { jsonrpc: "2.0", id: bookingId, method: "message/send", params: { text: options.prompt } },
    options.existingRestaurantSlots ?? []
  );
  const data = (rpcResp.result as any).artifacts[0].data as {
    venue: string;
    partySize: number;
    availableSlots: string[];
    recommendedSlot: string;
  };

  const busy = new Set(options.busyHours ?? []);
  let chosenSlot = data.recommendedSlot;
  let conflictNote: string | undefined;
  if (busy.has(19) && data.availableSlots.includes("8:45 PM")) {
    chosenSlot = "8:45 PM";
    conflictNote = "Skipped 7:15 PM due to an existing event on your calendar; negotiated 8:45 PM instead.";
  } else if (busy.has(20) && data.availableSlots.includes("9:15 PM")) {
    chosenSlot = "9:15 PM";
    conflictNote = "Skipped 8:00 PM due to an existing event on your calendar; negotiated 9:15 PM instead.";
  }

  transcript.push({
    from: card.name,
    to: "Annie",
    step: "Available Slots",
    text: `Open tables for ${data.partySize}: ${data.availableSlots.join(", ")}.`,
  });
  transcript.push({
    from: "Annie",
    to: card.name,
    step: "Calendar Cross-Check",
    text: conflictNote ?? `Calendar clear at ${chosenSlot}. Requesting 10-min hold for party of ${data.partySize}.`,
  });
  transcript.push({
    from: card.name,
    to: "Annie",
    step: "Temporary Hold",
    text: `Table for ${data.partySize} held at ${chosenSlot}. Awaiting user YES approval.`,
  });

  return {
    bookingId,
    venueType: "restaurant",
    agentName: card.name,
    agentUrl,
    venueName,
    slotLabel: chosenSlot,
    seatsOrParty: `Table for ${data.partySize}`,
    slots: data.availableSlots,
    conflictNote,
    transcript,
  };
}
