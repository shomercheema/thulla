# Thulla Online 0.3

Run node server.js with Node 22 or newer. Open http://localhost:3000 in separate tabs. No dependencies. Run node --test. On machines without loopback connections, set IN_PROCESS=1 to substitute an in-memory transport for the HTTP test.

Find a public table, invite friends by private link or code, or practise with three bots. Hosts can remove seats before play and start with 3 to 6 players. The first human remaining inherits host controls. Reload in the same tab to reconnect. After two minutes offline, a seat is released or automated. Leaving voluntarily does this immediately. Empty rooms are deleted.

Ace of spades opens. Follow suit when possible. An off-suit card immediately gives the trick to the highest lead-suit player, who leads again. Otherwise discard the trick and skip empty hands. The last player holding cards loses. If everyone empties on the same trick the last to play loses. Turns expire after 30 seconds. Rematches retain room scores.

Deploy render.yaml as a single free Node web service. The build runs tests. Health endpoint /health. Keep DATA_DIR unset. Rooms and scores are temporary and reset on restart or redeploy. No accounts, purchases or ads. Room links allow anyone holding them to join an open lobby. Keep seat tokens private.
