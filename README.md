# Hold'em night

Phone card games for friends at the same table. One phone hosts and the others join with a 4-letter code, a name and a PIN. Chip balances are kept on the host's phone.

- Texas Hold'em: https://doughy96.github.io/Bastard-Brag/
- Bastard Brag: https://doughy96.github.io/Bastard-Brag/brag.html
- Tidebreak (hex island building and trading): https://doughy96.github.io/Bastard-Brag/island.html

## Testing Tidebreak

`tests/combos.js` plays all-bot Tidebreak games for every lobby combination (the sea map with Classic and Chieftains rules, always 5 players, with no Trails & Raiders modules, each module on its own, and all modules together). Computer players fill empty seats, and each turn ends with a special build for everyone else. After every move it checks the rules: no negative hands, the bank never pays out more than 19 of a resource, piece limits hold, huts are never next to each other, guardian, palisade, card-hand and track limits hold, and the kraken track stays in range. Each game must also finish with a winner who has reached the target. It then prints a balance report: win share by seat, game length, where the winner's points came from, and which cards get played.

```
npm install playwright   # once, if Playwright isn't installed
node tests/combos.js 100 tests/report.md
```

The first argument is the number of games per combination. To test only some combinations, set `RULES` (`0` is Classic, `1` is Chieftains), for example `RULES=1 node tests/combos.js 50`. Set `MODS` to pick module sets, for example `MODS=none,trails,pearls+rivers,all` (module names: pearls, gentle, harbour, rivers, trails, raids, convoys). It also checks the module limits: pearl values, coins, warriors, raiders per tile, pilgrims and cart speed. The script exits with an error if any check fails. Run it after every rules change or new expansion.
