/** When an event starts. An all-day one has only a date, which is that day here, not midnight in London. */
export const eventDay = (start: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(start) ? `${start}T00:00` : start);
