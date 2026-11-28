# A Ripple Effect Initiative

We are a student-led volunteer group in Fort Worth. We work on affordable water
testing and run public education activities about microplastics.

See the [website copy checklist](docs/writing.md) before changing public text.

The [static publishing guide](docs/deployment/static.md) covers website updates and blog posts.

The earlier tap-water database is available on the [legacy branch](https://github.com/Abotboot/Ripple-Effect/tree/legacy).

## Stack

- Next.js 16 App Router, React 18, and TypeScript.
- Prisma and PostgreSQL for blog posts and crew login.
- Spark (`@sparkjsdev/spark`) and three.js for the Gaussian-splat opening scene.

## Run locally

```bash
npm ci
```

The home page renders without a database. For the blog and crew login, set
`DATABASE_URL` and `DIRECT_URL` in `.env` and apply the database migrations.

```bash
npx prisma migrate deploy
```

```bash
npm run dev
```

Open [localhost:3000](http://localhost:3000). Read updates at `/blog` and sign
in at `/admin` to write an update.

Build and start production in a POSIX shell. The `start` script uses POSIX
environment variable syntax.

```bash
npm run build && npm start
```

## Where things live

- `src/components/splat` contains the opening scene.
- `src/components/home` contains the home page sections.
- `tools/splat` contains the Blender pipeline that turns a mesh into splats.
- The scene looks for splat assets in `public/splats`.

## Credits

- `public/splats/jug.spz` is based on Poly Haven's CC0 [Plastic Bottle Gallon](https://polyhaven.com/a/plastic_bottle_gallon) model.
- Spark is MIT licensed.
