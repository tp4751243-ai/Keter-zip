
## Web site: test first, live only when asked

- Test site: this repository, branch `claude/confident-brown-d95gce`, deployed by Render to https://tzurat-hadaf-test.onrender.com (`render.yaml`).
- Live site: the private repository `tp4751243-ai/Tzurat--HaDaf`, branch `main`, deployed by Render to https://www.tzurathadaf.com (`deploy/render.live.yaml` becomes its `render.yaml`).
- Every change goes to the test site only. Push to the live repository only when the owner explicitly says to put it live, using the "Promote to live" action or the same steps by hand (copy `deploy/render.live.yaml` over `render.yaml`, push to `main`).
