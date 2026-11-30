import { createQueries } from '../db/queries.js';
import { bookingQueries } from '../db/bookings.js';
import { createAuth } from '../services/auth.js';
import { createBookingService, ServiceError } from '../services/bookings.js';
import { createSuggestionService } from '../services/suggestions.js';

function schema(properties) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

const identifier = { type: 'integer', minimum: 1 };
const date = { type: 'string', description: 'Sofia calendar date in YYYY-MM-DD format' };

export const tools = [
  { name: 'list_free_slots', description: 'List free workstation slots for a lab and a selected date.',
    inputSchema: schema({ labId: identifier, date }) },
  { name: 'my_bookings', description: 'List bookings owned by the current signed-in student.',
    inputSchema: schema({}) },
  { name: 'book_slot', description: 'Reserve one available workstation slot for the current user.',
    inputSchema: schema({ workstationId: identifier, slotStart: { type: 'string', format: 'date-time' } }) },
  { name: 'cancel_booking', description: 'Cancel a booking owned by the current signed-in user.',
    inputSchema: schema({ bookingId: identifier }) },
  { name: 'suggest_slot', description: 'Suggest one free slot from a lab and date using a short request.',
    inputSchema: schema({ labId: identifier, date, request: { type: 'string', maxLength: 240 } }) }
];

export function createToolHandler(pool, sessionToken, chooseSlot = null) {
  const auth = createAuth(createQueries(pool));
  const service = createBookingService(bookingQueries(pool));
  const suggestSlot = createSuggestionService(service, chooseSlot);
  const handlers = new Map([
    ['list_free_slots', (user, args) => service.listFreeSlots(user, args.labId, args.date)],
    ['my_bookings', user => service.listMyBookings(user)],
    ['book_slot', (user, args) => service.bookSlot(user, args)],
    ['cancel_booking', async (user, args) => {
      await service.cancelBooking(user, args.bookingId);
      return { cancelled: true };
    }],
    ['suggest_slot', (user, args) => suggestSlot(user, args)]
  ]);

  return async function callTool(name, args = {}) {
    const handler = handlers.get(name);
    if (!handler) throw new RangeError('Unknown tool.');
    try {
      const user = await auth.getSession(sessionToken);
      if (!user || user.role !== 'student') throw new ServiceError(401, 'A valid student session is required.');
      if (!args || typeof args !== 'object' || Array.isArray(args)) {
        throw new ServiceError(400, 'Tool arguments must be an object.');
      }
      const result = await handler(user, args);
      return { content: [{ type: 'text', text: JSON.stringify(result) }] };
    } catch (error) {
      return {
        isError: true,
        content: [{ type: 'text', text: error instanceof ServiceError ? error.message : 'The tool could not complete its request.' }]
      };
    }
  };
}
