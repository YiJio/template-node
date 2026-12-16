# PROJECT NAME
(more shield badges here for completion of projects for the most part)

## Overview

## Pick Up Where You Left Off

```bash
npm install
npm run dev      # http://localhost:5000, API docs at /api/docs
npm test
```

* **Status:**
* **Next steps:**
* **Known problems:**
* **Env values live in:** (password manager / host dashboard / ...)

## Utilization
(mostly explaining the package.json as well)

* Runtime: Node (ES modules) + Express 5
* Notable libraries used
  * Zod - validation, and the source of the API docs
  * argon2 + jose - password hashing and tokens
  * ...
* Services
  * ? - database
  * ? - storage
  * ...
* Deployment:

## Scripts

| Command | Does |
| ------- | ---- |
| `npm run dev` | Server with auto-restart |
| `npm start` | Production server |
| `npm test` | Smoke tests on the in-memory database |

## Database

Set `DB_DRIVER` in `.env`:

| Value | Needs | Notes |
| ----- | ----- | ----- |
| `memory` | nothing | Default. Data is lost on restart; refused in production |
| `mongodb` | `MONGO_URI` | Models in `db/mongodb/models/` |
| `mysql` | `MYSQL_URL` | Tables are created from `db/mysql/schema.sql` |

Only `memory` is covered by the tests. Run through signup and CRUD once against a real database before relying on it.

**New resource:** add its name to `COLLECTIONS` in `db/index.js`, then a model (MongoDB) or a table (MySQL).

## Authentication

Each file in `auth/methods/` is one method and is loaded automatically. **Delete the file to remove the method.**

| File | Method | Needs | Package to uninstall with it |
| ---- | ------ | ----- | ---------------------------- |
| `password.auth.js` | Email + password (argon2id) | - | `argon2` |
| `magic-link.auth.js` | Emailed sign-in link | an email provider in `lib/mailer.js` | - |
| `google.auth.js` | Google sign-in | `GOOGLE_CLIENT_ID` | - |
| `wechat.auth.js` | WeChat login (Mini Program and mobile app) | `WECHAT_MINI_APPID` + `_SECRET`, or `WECHAT_APP_ID` + `_SECRET` | - (also `lib/wechat.js`) |
| `passkey.auth.js` | Passkeys (WebAuthn) | correct `CLIENT_URL` | `@simplewebauthn/server` |
| `totp.auth.js` | Two-factor codes | - | `otpauth` |
| `api-key.auth.js` | `x-api-key` for scripts | - | - |

Sessions use a 15 minute access token and a 30 day refresh token that changes on every use. Replaying an old refresh token signs the user out everywhere. Browsers get `httpOnly` cookies; mobile apps and mini programs send `x-token-transport: body` and use `Authorization: Bearer`.

Before production: set `JWT_SECRET`, connect an email provider, and set `COOKIE_SAMESITE=none` only if the frontend is on a different site. Rate limits are kept in memory, so use a shared store if you run more than one instance.

## Linking Sign-in Methods

One person can have several ways to sign in, all opening the same account.

| Call (signed in) | Does |
| ---------------- | ---- |
| `POST /api/auth/wechat/mini/link` `{ code }` | Bind WeChat from a Mini Program (`/wechat/app/link` from a mobile app) |
| `POST /api/auth/google/link` `{ idToken }` | Bind Google |
| `POST /api/auth/password/link` `{ email, password }` | Add a password to a WeChat or Google account |
| `GET /api/auth/identities` | List linked accounts |
| `DELETE /api/auth/identities/:provider` | Unlink `wechat` or `google`, unless it is the only way in |
| `DELETE /api/auth/me` `{ password, code }` | Delete the account and its data |

* A WeChat or Google account that already belongs to someone else is never moved (409). The person signs out and signs in with it instead. Accounts are not merged.
* Signing in with an unknown WeChat **creates a new account**. To bind it to an existing one, sign in the other way first, then link.
* An email added with `password/link` is unverified. If someone later proves they own that email (email link or Google), the earlier password and linked accounts are removed.
* WeChat login shares one account across your Mini Program and mobile app only when both are bound on [open.weixin.qq.com](https://open.weixin.qq.com) (that provides the `unionid`).
* `password` is required to delete an account that has one; `code` when two-factor is on. Add your own collections to `deleteAccount()` in `auth/users.js`.

## API Docs

Open `/api/docs` (or `/api/openapi.json`). Docs come from the route definition itself:

```js
api.post('/', { summary: 'Create an item', auth: true, body }, protectRoute, createItem);
```

`body`, `params` and `query` are Zod schemas; the request is validated and documented from them. Read the result from `req.valid`. Docs are off in production unless `ENABLE_DOCS=true`.

## Project Structure

```text
server.js        # connect database, start
app.js           # middleware and routes
config/          # env.js
routes/          # *.route.js
controllers/     # *.controller.js
auth/            # session.js, tokens.js, users.js, methods/*.auth.js
middleware/      # protect-route, check-origin, rate-limit, error-handler
db/              # index.js + memory/, mongodb/, mysql/
lib/             # openapi, mailer, cloudinary, imagekit, puppeteer
utils/           # *.util.js
test/            # smoke.test.js
```

## Conventions

* Files: lowercase, singular, with a role suffix: `item.controller.js`, `user.model.js`, `item.route.js`
* Multi-word files: kebab-case (`protect-route.js`)
* Functions: `camelCase`; models and classes: `PascalCase`
* Relative imports include the `.js` extension
* Errors: `throw new HttpError(status, message)`; Express 5 catches async errors, so no `try/catch` needed

---

# Template Guide
_Delete this section once the project is set up._

## New Project Setup

1. Edit `package.json` **before** installing.
2. Remove what you don't need (checklist below).
3. `npm install`, `npm test`, then `npm run dev`.
4. In `.gitignore`, uncomment `.env*` **before the first commit**, then check that `git check-ignore .env` prints `.env`. If you kept the template's git history, `.env` is already tracked: run `git rm --cached .env`.

## Trimming Checklist

- [ ] Auth methods (table above)
- [ ] `db/mongodb/` + `mongoose`, or `db/mysql/` + `mysql2`
- [ ] `lib/cloudinary.js` + `cloudinary`
- [ ] `lib/imagekit.js` + `@imagekit/nodejs`
- [ ] `lib/puppeteer.js` + `puppeteer` (downloads a browser on install)
- [ ] `lodash` if unused
- [ ] Sample `item` route, controller and model
- [ ] `notes.txt`

## Changelog
See [CHANGELOG.md](CHANGELOG.md).
