# Publish the public site

Run the existing Next.js web service for the crew desk and PostgreSQL connection. Deploy the same branch as a Render Static Site with build command `npm ci --include=dev && npm run build:static` and publish directory `out`. Point the public domain at the static site after checking its preview URL.

The build reads published posts from `https://arei-web.onrender.com/api/publication`. The crew login opens on that same service, including for visitors with an old `/admin` bookmark. Set `CREW_ORIGIN` to the backend's own HTTPS origin if it moves. The static service needs no database credentials.

After publishing, editing, unpublishing, or deleting a post in the crew desk, choose **Manual Deploy → Deploy latest commit** on the static service. A successful build updates the homepage, blog, and announcement together. If the crew service is asleep, it wakes for the build. A failed publication request stops the build so Render keeps the previous deployment.

For local verification, run `npm run build:static` after installing dependencies, then serve `out` with `python -m http.server --directory out`. Home, blog, and published article URLs must work on a plain file server. No API or crew session data belongs in the public output.
