# Iron Pit

A fast arena deathmatch you play in the browser, with ten weapons, four connected areas and an Overdrive powerup. You can rocket jump onto a sniper perch, rail your friends across a lava pit, or bounce grenades round the containers in the yard. Send the link and you're all in the same arena. There's nothing to install and no account to make.

**[Play it here: valerykurchev-bit.github.io/iron-pit](https://valerykurchev-bit.github.io/iron-pit/)**

You need a keyboard and mouse. Nobody else online? Practice bots fill the arena until a friend joins.

![The reactor hall: catwalks around a glowing core, with the Overdrive platform halfway up](docs/1-reactor.png)

## The map

Four connected areas, about two and a half times the size of the first arena:

- **The foundry (the hub).** A rusted hall around a **lava pit**. Fall in and you burn.
  - **Bridge:** a narrow bridge crosses the pit, with the rocket launcher in the middle.
  - **Walkways:** two run along the walls, 4 m up. Stairs and jump pads lead up to them.
  - **Sniper perch:** it sits high on the west wall and holds the rail lance.
  - **East platform:** it holds the **mega health**.
- **The reactor hall (north).** A tall hall around a glowing reactor core.
  - **Catwalk:** a ring of catwalks runs round the walls.
  - **Overdrive:** a jump pad launches you to the platform around the core, where the **Overdrive** powerup waits.
- **The cooling tunnels (south).** A long concrete tunnel with pillars and a water channel down the middle.
- **The loading yard (east).** An open yard under a dusk sky.
  - **Cover:** shipping containers to fight around and climb.
  - **Balcony:** it looks down from the foundry.
  - **Watchtower:** a jump pad takes you up to it, where the **Nova cannon** is.

![The cooling tunnels, a rocket exploding between the pillars](docs/2-tunnels.png)

## Weapons

Ten weapons, as in the classic arena shooters, on keys <kbd>1</kbd> to <kbd>9</kbd> and <kbd>0</kbd>:

| Key | Weapon | What it does |
|---|---|---|
| 1 | **Pulse pistol** | Energy bolts with unlimited ammo. Everyone spawns with it. |
| 2 | **Scattergun** | Ten pellets. Strong up close. |
| 3 | **Twin scatter** | Both barrels at once: twenty pellets in a wide spray. Uses two shells. |
| 4 | **Chain rifle** | A fast, accurate machine gun. It climbs as you fire. |
| 5 | **Rotary cannon** | Six spinning barrels. Starts slow and spins up to a stream of bullets. |
| 6 | **Grenade launcher** | Grenades bounce off walls and go off after a few seconds, or as soon as they touch someone. |
| 7 | **Rocket launcher** | Big splash damage and big knockback. Look down, jump and fire to rocket jump. |
| 8 | **Storm blaster** | A rapid stream of hot energy bolts. |
| 9 | **Rail lance** | An instant beam that hits for 100 and passes through everyone in its path. It leaves a spiral trail in your colour. |
| 0 | **Nova cannon** | Charges for a moment, then fires a slow ball of energy. The ball zaps everyone it passes and ends in a huge blast. Uses 50 cells. |

You'll find health, armour shards, armour, ammo and the mega health around the map. **Overdrive** triples your damage for 20 seconds, and the other players can see you glowing.

![The loading yard from the watchtower, under the dusk sky](docs/3-yard.png)

## Controls

| | |
|---|---|
| Move | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> |
| Jump | <kbd>Space</kbd>. Hold it to keep hopping, and strafe in the air to build speed. |
| Aim and shoot | Mouse, left click |
| Switch weapon | <kbd>1</kbd> to <kbd>9</kbd>, <kbd>0</kbd>, or the mouse wheel. <kbd>Q</kbd> goes back to your last weapon. |
| Scoreboard | Hold <kbd>Tab</kbd> |
| Chat | <kbd>T</kbd> |
| Menu | <kbd>Esc</kbd> |

If the game runs slowly, set **Graphics** in the menu to **Low**. That turns off the sun's shadows and renders at a lower resolution.

<img src="docs/4-menu.png" alt="The menu: name, colour, mouse speed, volume, graphics and practice bots" width="60%">

## Playing with friends

- Everyone who opens [the link](https://valerykurchev-bit.github.io/iron-pit/) lands in the **main arena**.
- For your own arena, click **Private arena** in the menu, then **Copy invite link** and send it. A private arena is just a name after `#` in the link, for example `.../iron-pit/#lanparty`.
- **Practice bots** play when nobody else is in your arena, and leave as soon as someone joins. You can switch them off in the menu.
- There's no game server. Each player's browser sends its position and its shots to the others through two public MQTT relays ([EMQX](https://www.emqx.com/en/mqtt/public-mqtt5-broker) and [HiveMQ](https://www.hivemq.com/mqtt/public-mqtt-broker/)). The player who shoots decides whether the shot hit, as in many browser shooters. That makes aiming feel instant, but on a slow connection it's easy to cheat. It's a game for friends, not a ranked ladder.
- **Chat is not private.** The relays are public.

## Run it yourself

It's plain HTML and JavaScript modules, with no build step:

```bash
git clone https://github.com/valerykurchev-bit/iron-pit.git
cd iron-pit
python3 -m http.server 8000
# open http://localhost:8000
```

Before pushing a change, run `tools/version.sh`. It stamps every file link with a new version, so browsers never mix cached old files with new ones.

| File | What it does |
|---|---|
| `js/main.js` | Movement, weapons, damage, other players, bots, HUD |
| `js/map.js` | The map: geometry, textures drawn in code, lights, sky, pickups, bot waypoints |
| `js/net.js` | Multiplayer over the public MQTT relays |
| `js/sfx.js` | All the sounds, made with Web Audio, with a little room echo |
| `lib/three.module.min.js` | [three.js](https://threejs.org) r170 (MIT licence) |
| `lib/mqtt.esm.js` | [MQTT.js](https://github.com/mqttjs/MQTT.js) (MIT licence) |

Iron Pit is an original game inspired by the fast arena shooters of the late '90s. Its map, art, sounds and code were all made for it.
