# FLAG27

An unofficial, player-made 3D flag football game with 108 British and Irish flag football clubs, and 35 countries for the World Championship and the Euros. Not connected to BAFA, AFI or IFAF.

Open the page on a phone and add it to your home screen. It then opens full screen and works without signal.

Live matches between two phones go through free public message relays (broker.emqx.io and broker.hivemq.com). Messages are encrypted with a key made from the link, and the relays keep nothing.

Accounts are optional. They run on Firebase, and what the game keeps is listed under Versus, What we keep. Firebase web settings in this repository are public by design: access is controlled by the rules in Firebase.

Notifications are optional too, and off until somebody turns them on. `push/` is the small server that sends them, which runs on a free Cloudflare account.

- Results and fixtures: bafanffl.leaguerepublic.com and americanfootball.ie. National teams: the 2026 World Championships and 2025 European Championships, from Wikipedia and IFAF
- Commentary: AI voices, recorded in advance with ElevenLabs. Only the names a squad needs are fetched, and no names are sent anywhere
- Grounds: building outlines at the Nick Newbold Stadium and Platt Lane are from OpenStreetMap, © OpenStreetMap contributors (ODbL)
- 3D: three.js r128 (MIT). Player bodies: MakeHuman (CC0). Lettering: Barlow, Barlow Condensed, Quantico, Overpass and Sedgwick Ave Display (Open Font License)
