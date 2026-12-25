# atlas live request simulator

A 3D site that shows how atlas works. Follow one request to its response, raise the traffic to watch the system scale, or switch parts off to see how it copes. It is a static site built with React and Three.js, with no backend, tracking or outside requests.

```bash
npm install
npm run dev      # http://localhost:3100
npm run build    # writes dist/, which any static host can serve
```

| To change | Edit |
|---|---|
| The steps of a request | `src/data/traces.ts` |
| A part's position, name or text | `src/data/stations.ts` |
| Scaling, queue and failure behaviour | `src/sim.ts` |
| The "Other workflows" text | `src/data/guides.ts` |
| 3D models | `src/scene/Models.tsx` |
| Colours and surface effects | `src/scene/materials.ts` and `src/styles.css` |

## What is real and what is guessed

- **From the docs:** traffic levels, traffic shares, pod limits, requests per pod, cache hit rate, queries per request and worker speed. See [Capacity](../docs/capacity.md) and update both together. They are untested estimates.
- **Guesses made for this site:** how long pods, servers and failovers take, the time shown for each step, and the number of database queries at which catalog-service starts refusing requests.
- **Moving pulses** show where traffic goes. They are not one for each request.

Links such as `#order` play a request, and `#order/3` opens one step. Slow computers switch to light graphics by themselves. Browsers without WebGL 2 get the requests as text. If the visitor's system asks for reduced motion, the camera jumps and live pulses are off.
