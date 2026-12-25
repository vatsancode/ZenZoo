# Till tests

Run with `pnpm --filter @zenzoo/pos test`. They run the till's real services in Node: the database is
a real SQLite file, and only what the tablet itself provides (secure storage, network state, the
server) is replaced, by the small stand-ins in `stubs/`.
