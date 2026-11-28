# Doenit API

Read, create, change and delete Doenit tasks from anywhere: scripts, Zapier, Make, iOS Shortcuts, Android HTTP Shortcuts, or a plain `curl` command.

- [Quick start](#quick-start)
- [When will my task show up?](#when-will-my-task-show-up)
- [Authentication](#authentication)
- [Endpoints](#endpoints)
- [The task object](#the-task-object)
- [Request fields](#request-fields)
- [Dates](#dates)
- [Repeating tasks](#repeating-tasks)
- [Checklists](#checklists)
- [List tasks](#list-tasks)
- [Change a task](#change-a-task)
- [Delete a task](#delete-a-task)
- [Responses](#responses)
- [Error codes](#error-codes)
- [Examples](#examples)
- [Limits and privacy](#limits-and-privacy)

## Quick start

1. In Doenit, open **Settings** and **Sign in**.
2. Turn on **Sync**. The API works on the tasks Doenit keeps in the cloud, so it needs Sync.
3. Open the **API access** section.
4. Type a name for the key (for example "Zapier") and tap **Create key**.
5. Copy the key. **It is only shown once.**
6. Send a task:

```bash
curl -X POST https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks \
  -H "Authorization: Bearer dk_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name": "Koop melk"}'
```

## When will my task show up?

A task sent through the API is stored in the cloud straight away. Every device you are signed in on picks it up **within seconds** while it is online, or as soon as it comes back online. Tasks in a shared list reach everyone in the list.

Changes made in the app show up in the API right away too, as soon as the phone that made them is online.

## Authentication

Every request needs your key in the `Authorization` header:

```
Authorization: Bearer dk_<your key>
```

- **Treat a key like a password.** Anyone with it can read, add, change and delete your tasks.
- Doenit only stores a fingerprint (a SHA-256 hash) of the key, never the key itself. A lost key can't be recovered: revoke it and create a new one.
- To revoke a key, open **Settings → API access** and tap **Revoke** and confirm. It stops working immediately.
- You can have up to 10 keys, for example one per integration.
- Keys only work while **Sync** is on. With Sync off, every request gets a `403`.

## Endpoints

```
GET    https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks        List your tasks
POST   https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks        Create a task
PATCH  https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks/{id}   Change a task
DELETE https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks/{id}   Delete a task
```

Send `Content-Type: application/json` with `POST` and `PATCH`.

## The task object

Every endpoint that returns a task uses this shape:

```json
{
  "id": "8b1d6a8e-5d0c-4c1e-9f6a-2f7f0d7a1b2c",
  "name": "Betaal huur",
  "description": "",
  "due_date": null,
  "start_date": "2026-11-01",
  "important": true,
  "list_id": null,
  "repeat": { "interval": "monthly", "every": 1 },
  "checklist": [{ "id": "c1a…", "text": "Kontroleer die bedrag", "done": false }],
  "assignee": null,
  "after_task_id": null,
  "completed": false,
  "completed_at": null,
  "created_at": "2026-10-27T09:12:03.120Z",
  "updated_at": "2026-10-27T09:12:03.120Z"
}
```

- `start_date` holds the task's date. `due_date` is only set when the task spans a date range (then `start_date` is the start).
- `list_id` is the list the task is in, or `null` for the Inbox.
- `repeat` is `null` for a task that doesn't repeat. See [Repeating tasks](#repeating-tasks).
- `assignee` is the e-mail of the member of a shared list the task is assigned to, or `null`. See [Assigning tasks](#assigning-tasks).
- `after_task_id` is the task this one waits on, in the same list, or `null`. It is set in the app ("After task") and can't be sent to the API. When you complete the first task of a repeating chain, it comes back on its next date only once every task in the chain is done; then the whole chain starts over, as in the app. Moving a task to another list or deleting it takes it out of its chain: the task after it then waits on the task before it.
- `checklist` holds the items to tick off inside the task, in order. It is `[]` for a task without items. See [Checklists](#checklists).
- `completed` is `true` once the task is done. A repeating task never stays completed: completing it moves it on to its next date, as in the app. `completed_at` then shows when it was last done.

## Request fields

These are the fields you can send with `POST` (create) and `PATCH` (change).

| Field | Type | Required | Rules | Example |
|---|---|---|---|---|
| `name` | string | **yes** for `POST` | 1–500 characters | `"Koop melk"` |
| `description` | string | no | Up to 5000 characters | `"2 liter, volroom"` |
| `due_date` | string | no | A date, optionally with a time. See [Dates](#dates). Sent on its own, it becomes the task's date. | `"2026-10-10 17:00"` |
| `start_date` | string | no | Same as `due_date`; must be on or before it. Send both for a date range. | `"2026-10-09"` |
| `important` | boolean | no | Default `false` | `true` |
| `list_id` | string | no | A list of yours, or a shared list you belong to. In Doenit, open the list, tap its name and then **Copy list ID**. Leave it out (or send `null`) for the Inbox. | `"3f2c…"` |
| `repeat` | object | no | Makes the task repeat. Needs a `due_date` or `start_date`. See [Repeating tasks](#repeating-tasks). | `{"interval": "weekly"}` |
| `checklist` | array | no | Up to 100 items of `{ "text", "done" }`. See [Checklists](#checklists). | `[{"text": "Melk"}]` |
| `assignee` | string | no | The e-mail of a member of the shared list. `null` removes the assignee. See [Assigning tasks](#assigning-tasks). | `"anna@example.com"` |

Any other field is rejected with a `400`, so typos are caught early.

### Dates

Dates are year first: `YYYY-MM-DD`, optionally followed by a time `HH:mm` after a space or a `T`. Leading zeros are optional.

| You send | Saved as |
|---|---|
| `2026-05-05` or `2026-5-5` | 5 May 2026 (all day) |
| `2026-05-05 09:00` or `2026-5-5 9:00` | 5 May 2026, 09:00 |
| `2026-05-05T09:00:00Z` or `2026-05-05T09:00:00+02:00` | 5 May 2026, 09:00 |
| `2026-13-01` | 1 January 2027 |

- The time is kept exactly as you write it. Seconds and a timezone (`Z`, `+02:00`) are allowed but ignored.
- Values past the end of a month or year roll over, so `2026-02-30` is 2 March and `24:00` is midnight the next day.
- Any other format, such as `05/06/2026` or `5 May 2026`, is rejected with a `400`.

## Repeating tasks

Add a `repeat` object to make a task come back when you complete it, just like choosing **Repeat** in the app. A repeating task needs a `due_date` or `start_date`; that is the first time it is due.

| Field | Type | Required | Rules |
|---|---|---|---|
| `interval` | string | **yes** | One of the intervals below. |
| `every` | number | no | Whole number from 1 to 500, default `1`. Only for `daily`, `weekly`, `monthly` and `yearly`. |
| `days` | array of strings | only for `weekly_custom_days` | Any of `sun`, `mon`, `tue`, `wed`, `thu`, `fri`, `sat` (case doesn't matter). |

| `interval` | Repeats |
|---|---|
| `daily` | Every day, or every `every` days |
| `workdaily` | Every weekday (Monday to Friday) |
| `weekly` | Every week, or every `every` weeks |
| `weekly_custom_days` | On the chosen `days` every week |
| `monthly` | Every month, or every `every` months |
| `yearly` | Every year, or every `every` years |

Every second week:

```json
{ "name": "Sit die vullisdromme buite", "due_date": "2026-10-12 07:00", "repeat": { "interval": "weekly", "every": 2 } }
```

Mondays, Wednesdays and Fridays:

```json
{ "name": "Oefen", "due_date": "2026-10-12 06:00", "repeat": { "interval": "weekly_custom_days", "days": ["mon", "wed", "fri"] } }
```

Leave `repeat` out (or send `null`) for a task that doesn't repeat. An unknown `interval`, an unknown field inside `repeat`, or `every`/`days` used with an interval that doesn't support them is rejected with a `400`.

> Doenit versions released before repeat support add the task without repeating. Update the app to get repeating tasks.

## Checklists

Send `checklist` as an array of items to give a task things to tick off, just like the checklist in the app.

| Field | Type | Rules |
|---|---|---|
| `text` | string | **Required.** 1–300 characters. |
| `done` | boolean | Default `false`. |
| `id` | string | Leave it out for a new item. To change an item, send it back with the `id` the API gave it. |

```json
{ "name": "Inkopies", "checklist": [{ "text": "Melk" }, { "text": "Brood", "done": true }] }
```

- With `PATCH`, `checklist` replaces the whole list. Send `[]` or `null` to remove every item.
- When a repeating task is completed, every item is open again for the next time.
- An unknown field inside an item, an empty `text` or more than 100 items is rejected with a `400`.

## List tasks

```
GET /api/v1/tasks
```

Returns all your open tasks, from your Inbox and every list you can see, as an array of [task objects](#the-task-object).

Add `?include_completed=true` to include completed tasks.

```bash
curl https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks \
  -H "Authorization: Bearer dk_YOUR_KEY"
```

## Assigning tasks

Send `assignee` with the e-mail address of a member of the task's shared list, as `POST` or `PATCH`:

```json
{ "name": "Koop melk", "list_id": "3f2c…", "assignee": "anna@example.com" }
```

- Only tasks in a shared list can be assigned. A task in a private list or the Inbox with an `assignee` gets a `400`.
- The person must be a member of that list; otherwise you get a `400`.
- Send `"assignee": null` with `PATCH` to remove the assignee.
- Assigning someone else sends them the same "New task assigned" notification (and push) as the app does. Assigning yourself doesn't.

## Change a task

```
PATCH /api/v1/tasks/{id}
```

Send only the fields you want to change. Any [request field](#request-fields) works, plus:

| Field | Type | Rules |
|---|---|---|
| `completed` | boolean | `true` completes the task, `false` opens it again. Completing a repeating task moves it on to its next date. |

- Send `null` to clear a field, for example `"due_date": null` or `"repeat": null`.
- The result must still be a valid task: a repeating task needs a date, and `start_date` must be on or before `due_date`.
- `list_id` can change between your private lists and the Inbox. Moving a task to or from a shared list is rejected with a `400`: do that in the app.
- Returns the changed [task object](#the-task-object).

```bash
curl -X PATCH https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks/8b1d6a8e-5d0c-4c1e-9f6a-2f7f0d7a1b2c \
  -H "Authorization: Bearer dk_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"completed": true}'
```

## Delete a task

```
DELETE /api/v1/tasks/{id}
```

Deletes the task on all your devices (and for everyone in the list, for a task in a shared list). Returns `{ "ok": true }`.

## Responses

Every response uses the same shape.

**Success**: `200 OK`, or `201 Created` for a new task.

```json
{ "ok": true, "value": { "id": "8b1d6a8e-5d0c-4c1e-9f6a-2f7f0d7a1b2c", "name": "Koop melk", "...": "..." } }
```

`value` is a [task object](#the-task-object), an array of them for `GET`, or left out for `DELETE`.

**Failure**

```json
{ "ok": false, "error": "name is required" }
```

## Error codes

| Status | Meaning | What to do |
|---|---|---|
| `400` | The request body is invalid (missing `name`, bad date, unknown field, unknown list, bad `repeat`, …). | Read `error`, fix the request. |
| `401` | The key is missing, mistyped or revoked. | Check the `Authorization` header or create a new key. |
| `403` | Sync is off. | Turn on **Sync** in Doenit's settings. |
| `404` | Wrong URL, or no task with that id (it may have been deleted). | Use `/api/v1/tasks` or `/api/v1/tasks/{id}`. |
| `405` | Wrong HTTP method. | `GET`/`POST` on `/v1/tasks`, `PATCH`/`DELETE` on `/v1/tasks/{id}`. |
| `500` | Something went wrong on our side. | Try again later. |

## Examples

### curl

```bash
curl -X POST https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks \
  -H "Authorization: Bearer dk_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name": "Betaal huur", "due_date": "2026-11-01", "important": true}'
```

A repeating task, due on the 1st of every month:

```bash
curl -X POST https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks \
  -H "Authorization: Bearer dk_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name": "Betaal huur", "due_date": "2026-11-01", "repeat": {"interval": "monthly"}}'
```

### JavaScript

```js
const response = await fetch("https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks", {
  method: "POST",
  headers: { Authorization: "Bearer dk_YOUR_KEY", "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Bel die loodgieter", due_date: "2026-10-12 09:00" }),
});
const result = await response.json();
if (!result.ok) console.error(result.error);
```

### Python

```python
import requests

result = requests.post(
    "https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks",
    headers={"Authorization": "Bearer dk_YOUR_KEY"},
    json={"name": "Gee die plante water", "list_id": "3f2c…"},
).json()

if not result["ok"]:
    print(result["error"])
```

### iOS Shortcuts

1. Add the **Ask for Input** action (Text). This is the task name.
2. Add **Get Contents of URL**:
   - URL: `https://africa-south1-doenit2.cloudfunctions.net/api/v1/tasks`
   - Method: `POST`
   - Headers: `Authorization` = `Bearer dk_YOUR_KEY`
   - Request Body: `JSON`, with field `name` = *Provided Input*
3. Run it, or say "Hey Siri, *shortcut name*".

### Android (HTTP Shortcuts app)

1. Create a new shortcut with method `POST` and the URL above.
2. Under **Request Headers**, add `Authorization` = `Bearer dk_YOUR_KEY`.
3. Under **Request Body**, choose *Custom Text* with content type `application/json` and body `{"name": "{{task}}"}`. Add a text variable called `task` that prompts for the name.
4. Add the shortcut to your home screen.

## Limits and privacy

- **Sync is required.** The API works on the copy of your tasks that Sync keeps in the cloud (Google Firebase, Johannesburg). With Sync off, the API is switched off too.
- **Keys:** at most 10 per account. Only a hash of each key is stored.
- **Lists:** `list_id` must be one of your lists or a shared list you are a member of; others are rejected. The API can read and change every task in your shared lists, just like you can in the app.
