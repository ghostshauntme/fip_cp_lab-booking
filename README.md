# Lab Booking

University laboratory workstation booking system.

Course project for Technical University of Sofia.

## Run the first slice

Use Node.js 22 or later and a PostgreSQL database. A Neon connection string works
as `DATABASE_URL`. Copy `.env.example` to `.env`, then set `DATABASE_URL`,
`SEED_EMAIL` for an address you control, and a private `SEED_PASSWORD` of
12–128 characters.

```sh
npm ci
npm run migrate
npm run seed
npm start
```

Open http://localhost:3000 and sign in with the seeded account. The lab list
comes from PostgreSQL. The seed command preserves existing credentials.

For integration tests, set `TEST_DATABASE_URL` to an isolated PostgreSQL
database and run `npm test` or `npm run test:coverage`.
