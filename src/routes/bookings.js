export function registerBookingRoutes(app, service, getSession, requireJson, json) {
  app.get('/api/labs/:id/slots', async (request, response) => {
    response.json(await service.listFreeSlots(await getSession(request), request.params.id, request.query.date));
  });
  app.get('/api/bookings', async (request, response) => {
    response.json(await service.listMyBookings(await getSession(request)));
  });
  app.post('/api/bookings', requireJson, json, async (request, response) => {
    response.status(201).json(await service.bookSlot(await getSession(request), request.body));
  });
  app.delete('/api/bookings/:id', async (request, response) => {
    await service.cancelBooking(await getSession(request), request.params.id);
    response.status(204).end();
  });
  app.post('/api/labs', requireJson, json, async (request, response) => {
    response.status(201).json(await service.addLab(await getSession(request), request.body));
  });
  app.post('/api/labs/:id/workstations', requireJson, json, async (request, response) => {
    response.status(201).json(await service.addWorkstation(await getSession(request), request.params.id, request.body));
  });
  app.get('/api/staff/bookings', async (request, response) => {
    response.json(await service.listAllBookings(await getSession(request)));
  });
}
