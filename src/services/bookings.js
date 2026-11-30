export class ServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requireUser(user) {
  if (!user) throw new ServiceError(401, 'Please sign in first.');
}

function requireStaff(user) {
  requireUser(user);
  if (user.role !== 'staff') throw new ServiceError(403, 'Only lab staff can use this feature.');
}

function id(value) {
  if (!['string', 'number'].includes(typeof value) || !/^\d+$/.test(String(value))) {
    throw new ServiceError(400, 'Please choose a valid item.');
  }
  const parsed = Number(value);
  if (parsed < 1 || parsed > 2147483647) throw new ServiceError(400, 'Please choose a valid item.');
  return parsed;
}

function text(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > 120) {
    throw new ServiceError(400, label + ' must be between 1 and 120 characters.');
  }
  return value.trim();
}

function validDate(date) {
  if (typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
}

export function createBookingService(queries) {
  return {
    listFreeSlots(user, labId, date) {
      requireUser(user);
      if (!validDate(date)) throw new ServiceError(400, 'Please choose a valid calendar date.');
      return queries.listSlots(id(labId), date);
    },
    listMyBookings(user) {
      requireUser(user);
      return queries.listBookings(user.user_id);
    },
    async bookSlot(user, input = {}) {
      requireUser(user);
      const workstation = id(input.workstationId);
      const start = input.slotStart;
      if (typeof start !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:00:00(?:\.000)?Z$/.test(start)
        || !validDate(start.slice(0, 10)) || !Number.isFinite(Date.parse(start))) {
        throw new ServiceError(400, 'Please choose a valid slot.');
      }
      try {
        const booking = await queries.insertBooking(user.user_id, workstation, start);
        if (!booking) throw new ServiceError(400, 'This workstation or time is unavailable.');
        return booking;
      } catch (error) {
        if (error.code === '23505') throw new ServiceError(409, 'This slot has already been booked.');
        throw error;
      }
    },
    async cancelBooking(user, bookingId) {
      requireUser(user);
      const booking = id(bookingId);
      const owner = await queries.bookingOwner(booking);
      if (owner === undefined) throw new ServiceError(404, 'This booking was not found.');
      if (owner !== user.user_id) throw new ServiceError(403, 'You can cancel only your own bookings.');
      if (!await queries.deleteBooking(booking, user.user_id)) {
        throw new ServiceError(404, 'This booking was not found.');
      }
    },
    async addLab(user, input = {}) {
      requireStaff(user);
      try {
        return await queries.addLab(text(input.name, 'Name'), text(input.location, 'Location'));
      } catch (error) {
        if (error.code === '23505') throw new ServiceError(409, 'This lab already exists.');
        throw error;
      }
    },
    async addWorkstation(user, labId, input = {}) {
      requireStaff(user);
      try {
        return await queries.addWorkstation(id(labId), text(input.label, 'Label'));
      } catch (error) {
        if (error.code === '23505') throw new ServiceError(409, 'This workstation already exists.');
        if (error.code === '23503') throw new ServiceError(404, 'This lab was not found.');
        throw error;
      }
    },
    listAllBookings(user) {
      requireStaff(user);
      return queries.listBookings();
    }
  };
}
