# Iron Pit

A fast arena deathmatch you play in the browser. You can rocket jump onto a sniper perch, rail your friends across a lava pit, and grab the mega health before anyone else does. Send the link and you're all in the same arena. There's nothing to install and no account to make.

**[Play it here: valerykurchev-bit.github.io/iron-pit](https://valerykurchev-bit.github.io/iron-pit/)**

You need a keyboard and mouse. Nobody else online? Practice bots fill the arena until a friend joins.

![The arena seen from the south walkway: crates, pillars, jump pads and bots fighting](docs/1-arena.png)

## The arena

It's a rusted foundry built around a **lava pit**. If you fall in, you burn.
- **The bridge:** a narrow walkway crosses the pit. The **rocket launcher** waits in the middle of it.
- **Walkways:** two run along the north and south walls, 4 m up. Stairs climb to them, or a **jump pad** launches you there.
- **The sniper perch:** it sits high on the west wall with the **rail lance**. A jump pad gets you up, and so does a good rocket jump.
- **The east platform:** it holds the **mega health**.
- **Cover:** pillars and crates all over the floor.

## Weapons

| Key | Weapon | What it does |
|---|---|---|
| 1 | **Pulse pistol** | Fast energy bolts with unlimited ammo. Everyone spawns with it. |
| 2 | **Scattergun** | Ten pellets: brutal up close, useless far away. |
| 3 | **Rocket launcher** | Big splash damage and big knockback. Look down, jump and fire to rocket jump. |
| 4 | **Rail lance** | An instant beam that hits for 100. Slow to reload, so make it count. |

You'll find health, armour, ammo and the mega health around the map. Each comes back a little while after someone takes it.

## Controls

| | |
|---|---|
| Move | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> |
| Jump | <kbd>Space</kbd>. Hold it to keep hopping, and strafe in the air to build speed. |
| Aim and shoot | Mouse, left click |
| Switch weapon | <kbd>1</kbd> to <kbd>4</kbd> or the mouse wheel |
| Scoreboard | Hold <kbd>Tab</kbd> |
| Chat | <kbd>T</kbd> |
| Menu | <kbd>Esc</kbd> |

<p>
  <img src="docs/2-fragged.png" alt="The death screen: Fragged by Valery" width="49%">
  <img src="docs/3-menu.png" alt="The menu: pick a name and colour, then play" width="49%">
</p>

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
| `js/map.js` | The arena: geometry, textures drawn in code, lights, pickups, bot waypoints |
| `js/net.js` | Multiplayer over the public MQTT relays |
| `js/sfx.js` | All the sounds, made with Web Audio |
| `lib/three.module.min.js` | [three.js](https://threejs.org) r170 (MIT licence) |
| `lib/mqtt.esm.js` | [MQTT.js](https://github.com/mqttjs/MQTT.js) (MIT licence) |

Iron Pit is an original game inspired by the fast arena shooters of the late '90s. Its map, art, sounds and code were all made for it.
