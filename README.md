# Daniel Robinson, portfolio (block edition)

Two rooms built from blocks, lit like a shader pack: Professional life and Personal life. React 19, TypeScript, Vite, Tailwind 4, GSAP and Three.js.
All textures, the skins, icons and sounds were made for this project. No game files are used.
Not affiliated with Mojang or Microsoft.

## Run it
    npm install
    npm run dev       # http://localhost:5173  (GitHub and LeetCode numbers work here too)
    npm run build

## Put it online (free)
Push this folder to a GitHub repo, then import it on vercel.com. No settings to change.
The two files in `api/` fetch your live GitHub and LeetCode numbers.

## Edit your details
Almost everything (links, emails, education, projects, activities, interests) is in `src/content.ts`.
Résumé: replace `public/Daniel_Robinson_Resume.pdf`, keep the name.

## Playing with it
- Click Daniel or anything in the room for the wheel. Click the floor to walk him there.
- Drag to circle the room. Right-drag, Shift-drag or two fingers slide the view. Ctrl + scroll or pinch zooms.
- The camera button (top right) has set views, a 360° tour and the shader setting.
- `/` or the console button opens the cheat console. Type `help`.

## Shaders
Procedural noise, normal and roughness maps, GTAO, soft shadows, subsurface scattering, planar reflections,
Fresnel rim light, volumetric fog, emissive bloom and ACES tone mapping.
**Fancy** has all of it. **Fast** leaves out ambient occlusion, fog and reflections, and is the default on touch screens.
If Fancy stutters, the site drops to Fast on its own unless you picked a setting. Console: `shaders fancy | fast | off`.

## Where things are
| What | File |
|---|---|
| The two rooms, block by block | `src/voxel/rooms.ts` |
| Materials and textures | `src/voxel/kit.ts` |
| Shader effects | `src/voxel/shading.ts`, `src/voxel/pipeline.ts` |
| Daniel's joints and poses | `src/voxel/character.ts`, `src/voxel/world.ts` |
| Skins (64×64, the standard layout) | `public/skins/`, drawn by `tools/make_skins.py` |
| Wheel choices, pop-up text, secrets | `src/game.ts` |
| Cheat commands | `src/components/Console.tsx` |
| Loading screen | `src/components/Loading.tsx` |
| Main menu (unchanged) | `src/components/Hud.tsx`, `Professional.tsx`, `Personal.tsx` |
| Colours and layout | `src/index.css` |

## Secrets (spoilers)
Twelve in total, mostly on the Personal side.
1. Show a drawing, from the wheel on Daniel.
2. Tap the name four times.
3. Tap the countdown five times.
4. Bed: look under it (or type `cat`).
5. Window: watch the moon three times (or type `judas`).
6. Alarm clock: ring it three times.
7. Bookshelf: read three times.
8. Monitor: switch it on.
9. Click Daniel five times quickly.
10. Let him sleep in the bed.
11. Type `larp`.
12. Step through either poster.
