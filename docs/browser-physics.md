# Browser physics and fluids for Artlab

Choose the solver by what must move. For dominoes and marbles, start with Rapier. For smoke, transport a density and temperature field through moving air. For a cylinder warming a crankcase, track energy in connected parts. These can share a simulation clock while running at different rates.

This survey uses upstream projects and their browser builds or demonstrations. The links distinguish reusable libraries from examples to adapt. Licenses identify the upstream project or wrapper, and bundled dependencies and assets can have separate terms. The recommendations are based on capabilities and integration cost. No cross-engine performance benchmark was run.

## Rigid bodies, joints and collision queries

| Project | Browser path and license | Where it fits |
| --- | --- | --- |
| [Rapier](https://github.com/dimforge/rapier) and [JS guide](https://rapier.rs/docs/user_guides/javascript/getting_started_js/) | Rust to WASM, Apache-2.0 | First choice for 3D piles, friction, restitution, sensors, joints and continuous collision detection. Artlab already declares the 3D compat package and allows it through ModuleCompiler. The 2D build is separate. |
| [JoltPhysics.js](https://github.com/jrouwe/JoltPhysics.js) | Emscripten, MIT | Alternative for large rigid scenes, vehicles and constraints. Evaluate the single-thread build first and account for native object lifetimes. |
| [cannon-es](https://github.com/pmndrs/cannon-es) | JS modules, MIT | Easy to step through in a teaching example. Try for a small marble track or spring suspension with no WASM loader. |
| [Ammo.js](https://github.com/kripken/ammo.js) | Bullet via Emscripten, zlib | Useful for existing Bullet content and soft-body experiments. Check the selected build's exposed APIs and explicitly destroy native allocations. |
| [PhysX WebIDL](https://github.com/fabmax/physx-js-webidl) | PhysX 5 WASM, MIT bindings | Consider for vehicles, articulations and scene queries. Verify binding coverage. CUDA features are unavailable in this port. |
| [MuJoCo](https://github.com/google-deepmind/mujoco/blob/main/wasm/README.md) | Official JS/WASM, Apache-2.0 | Best candidate here for a separate linkage or actuator study with contact. Requires masses, inertias, constraints and a mechanism model. Keep prescribed crank timing for disassembly. |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | JS, MIT | Accelerate ray and shape queries on static terrain or an engine shell. Supply your own integration and collision response. Check Three r170 compatibility when pinning. |
| [Matter.js](https://github.com/liabru/matter-js) | JS, MIT | Fast route to interactive 2D stacks, pendulums and Canvas constraints. |
| [Planck.js](https://github.com/piqnt/planck.js) | JS/TS, MIT | Box2D-style 2D mechanics for gears, chains and contact-driven events. |
| [box2d-wasm](https://github.com/Birch-san/box2d-wasm) | WASM, zlib wrapper | TypeScript bindings to the Box2D 2.x API. The linked LiquidFun variant adds interactive 2D particle fluids. Check API version before following newer Box2D tutorials. |

## Fluids, deformables and effects

| Project | Browser path and license | Where it fits |
| --- | --- | --- |
| [WebGL Fluid Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation) | WebGL, MIT demo | Adapt its texture passes for interactive dye or exhaust in a plane. Add buoyancy and a solid mask for rising smoke around a silhouette. |
| [Trinity](https://github.com/jamportz/Trinity) | WebGL, MIT demo | Programmable volumetric flow and rendering reference for a smoke plume. Bound the simulation to a small box around the outlet. |
| [Salva](https://github.com/dimforge/salva) | Rust, WASM demos, Apache-2.0 | Particle fluids in 2D or 3D with solid coupling. Budget for a Rust bridge and verify Rapier version compatibility before promising two-way interaction. |
| [Splash](https://github.com/matsuoka-601/Splash) | WebGPU, MIT demo | MLS-MPM liquid splashes and free surfaces. Useful for a pouring or sloshing study. Requires GPU compute and a liquid surface renderer. |
| [WebLBM](https://github.com/LennartPaduch/WebLBM) | WebGPU, MIT | D2Q9 lattice Boltzmann flow around obstacles. Try a 2D cooling-fin section with inlet flow and a wake. Add scalar transport separately for temperature. |
| [Aeolus](https://github.com/ylfeid/aeolus) | WebGPU, MIT demo | Wind tunnel with lift, drag and vortex shedding. Useful for showing the effect of changing a profile or angle of attack. |
| [OpenFOAM WASM](https://github.com/FoamScience/openfoam-wasm) | Emscripten worker, OpenFOAM GPLv3 | The example builds blockMesh and scalarTransportFoam. Use for a small transported scalar case with a supplied velocity field. Additional solvers require builds. Check distribution obligations before bundling. |
| [Roquefort](https://github.com/Bercon/roquefort) | WebGPU, AGPL-3.0 | Fluid visualization reference. Review network and distribution terms before incorporating code. |
| [XPBD cloth](https://github.com/jspdown/cloth) | WebGPU, MIT demo | GPU constraint projection for cloth-sim. Test stretch, pinning and collisions as the grid grows. |
| [three.quarks](https://github.com/Alchemist0823/three.quarks) | Three.js, MIT | Particle emitters for impact sparks, trails and dust. Drive emission from impact impulse or ignition timing. Supply collision data from the physics world. |

## Integration order and checks

1. **Domino-chain and marble-run.** Complete [RigidWorld](../src/physics/RigidWorld.ts) first. It can initialize Rapier, but addBody stores transforms, applyForce is unfinished and callbacks need a contact event queue. Create body and collider handles, use boxes and spheres with a fixed track, and sync position and quaternion back to Three. Start at 1/60 s with bounded catch-up and interpolation. Enable continuous detection on fast marbles. Check for tunneling, resting jitter and repeatable toppling at different render rates. Free the world on teardown.
2. **Voronoi-shatter and physics-particles.** Use convex proxies for large fragments. Use pooled sprites for fine dust. Threshold impacts and cap emitters per frame. Keep pairwise gravity in n-body-gravity, where a uniform downward acceleration would change the problem.
3. **Fluid-2d and engine exhaust.** The [existing solver](../examples/fluid-2d/fluid-2d.ts) already projects velocity on a 96² grid. Start with a second advected scalar for heat, cooling and an upward force proportional to temperature excess. Inject smoke at each exhaust pulse. Check flow divergence, wall leakage and numerical diffusion before increasing resolution. For quantitative airflow, compare grid refinements and known reference cases.
4. **Delivery.** Add new package imports to the IDE resolver, linter and runtime as needed. Exercise offline ZIP loading and the /artlab/ base path. Run expensive CPU solves in workers and batch transforms. Prefer ordinary WASM initially. [Emscripten pthreads](https://emscripten.org/docs/porting/pthreads.html) need shared memory and cross-origin isolation. Probe [WebGPU adapter availability](https://developer.mozilla.org/en-US/docs/Web/API/GPU/requestAdapter) and retain a WebGL or CPU path. Measure initialization, p95 frame time, GPU memory and repeated scene teardown on mobile and desktop.

## Heat in both engine demos

[EngineHeat](../src/stdlib/scene/EngineHeat.ts) counts crank crossings over a 720° cycle. Each firing deposits energy into the head and queues a hot charge for release 150° later. Load varies combustion input at fixed RPM, retaining an idle contribution at zero load. Displacement scales the input and flow. The slider does not model propeller torque.

Each riser has eight gas cells and eight wall cells. Gas flows downstream and transfers heat to the metal. Neighboring wall cells conduct in both directions. A shared eight-cell collector averages the incoming streams and approximates both exhaust layouts. Short substeps resolve crank timing and limit transport error. Shaft speed drives forced cooling even with the magnetos off. After shutdown, natural cooling and conduction continue, so the sump can get hotter while the pipes cool.

Heat shows metal temperatures on a 20–750°C false-color scale. Each pipe samples an interpolated texture along its length. The strip reports head, gas and wall at each port, plus collector outlet metal. All coefficients are illustrative. Calibration would require measurements of flow, fuel burn, geometry, thermal properties and transient temperatures.
