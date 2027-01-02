# Job Tracker — External API Documentation

Base URL: `https://myjobtracker0.netlify.app/api`

---

## Authentication

All write endpoints require an API key via the `x-api-key` header.

```
x-api-key: YOUR_INGEST_API_KEY
```

Contact the administrator to obtain an API key.

---

## Add a Job Application

### `POST /api/ingest/applied`

Add a job application from an external system (e.g., browser extension, automation script, third-party integration).

**Idempotent** — if the same company + title already exists, the request is silently skipped (returns `200` with `duplicate: true`).

#### Request Headers

| Header | Required | Value |
|--------|----------|-------|
| `Content-Type` | Yes | `application/json` |
| `x-api-key` | Yes | Your ingest API key |

#### Request Body (JSON)

| Field | Alt Keys | Required | Description |
|-------|----------|----------|-------------|
| `title` | `Job Title`, `jobTitle` | **Yes** | Position / job title |
| `company` | `Company` | **Yes** | Company name |
| `platform` | `Platform` | No | Source platform (e.g., LinkedIn, Xing, Stepstone) |
| `dateApplied` | `Date Applied`, `date` | No | Date applied. Accepts: ISO (`2026-06-05`), DD/MM/YYYY, DD.MM.YY. Defaults to today. |

#### Example — cURL

```bash
curl -X POST https://myjobtracker0.netlify.app/api/ingest/applied \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{
    "title": "Senior QA Engineer",
    "company": "Google",
    "platform": "LinkedIn",
    "dateApplied": "05/06/2026"
  }'
```

#### Example — Python

```python
import requests

response = requests.post(
    "https://myjobtracker0.netlify.app/api/ingest/applied",
    headers={
        "Content-Type": "application/json",
        "x-api-key": "YOUR_API_KEY"
    },
    json={
        "title": "Senior QA Engineer",
        "company": "Google",
        "platform": "LinkedIn",
        "dateApplied": "05/06/2026"
    }
)
print(response.status_code, response.json())
```

#### Example — JavaScript

```javascript
const response = await fetch("https://myjobtracker0.netlify.app/api/ingest/applied", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-api-key": "YOUR_API_KEY"
  },
  body: JSON.stringify({
    title: "Senior QA Engineer",
    company: "Google",
    platform: "LinkedIn",
    dateApplied: "05/06/2026"
  })
});
const data = await response.json();
console.log(data);
```

---

### Responses

#### `201 Created` — New entry added

```json
{
  "ok": true,
  "entry": {
    "id": "ext-a1b2c3d4e5",
    "title": "Senior QA Engineer",
    "company": "Google",
    "platform": "LinkedIn",
    "dateApplied": "2026-06-05",
    "coverLetter": "",
    "outcome": "Pending",
    "notes": ""
  }
}
```

#### `200 OK` — Duplicate (already exists)

```json
{
  "ok": true,
  "duplicate": true,
  "message": "Already in Applied Log",
  "entry": {
    "title": "Senior QA Engineer",
    "company": "Google",
    "platform": "LinkedIn",
    "dateApplied": "2026-06-05"
  }
}
```

#### `400 Bad Request` — Missing required fields

```json
{
  "error": "Job Title and Company are required"
}
```

#### `401 Unauthorized` — Missing or invalid API key

```json
{
  "error": "Missing or invalid API key"
}
```

---

## Apply from Top Matches

### `POST /api/top-matches/:id/apply`

Move a job from the Top Matches (external job board) to the Applied tab.

#### Request Headers

| Header | Required | Value |
|--------|----------|-------|
| `Content-Type` | Yes | `application/json` |
| `x-api-key` | Yes | Your ingest API key |

#### Request Body (JSON)

| Field | Required | Description |
|-------|----------|-------------|
| `title` | **Yes** | Position / job title |
| `company` | **Yes** | Company name |
| `url` | No | Original job posting URL |
| `location` | No | Job location (e.g., "Berlin, Germany") |
| `workplace` | No | `Remote`, `Hybrid`, or `On-site` |
| `employmentType` | No | `Full-time`, `Part-time`, `Contract`, etc. |
| `salary` | No | Salary range or amount |
| `source` | No | Source platform (defaults to "Arbeitnow") |

#### Example — cURL

```bash
curl -X POST https://myjobtracker0.netlify.app/api/top-matches/senior-qa-google/apply \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{
    "title": "Senior QA Engineer",
    "company": "Google",
    "url": "https://www.arbeitnow.com/jobs/senior-qa-engineer-google",
    "location": "Berlin, Germany",
    "workplace": "Hybrid",
    "employmentType": "Full-time",
    "salary": "€70,000 - €90,000",
    "source": "Arbeitnow"
  }'
```

#### Response — `201 Created`

```json
{
  "ok": true,
  "entry": {
    "id": "senior-qa-google",
    "title": "Senior QA Engineer",
    "company": "Google",
    "platform": "Arbeitnow",
    "dateApplied": "2026-06-05",
    "coverLetter": "",
    "outcome": "Pending",
    "notes": "",
    "url": "https://www.arbeitnow.com/jobs/senior-qa-engineer-google",
    "location": "Berlin, Germany",
    "workplace": "Hybrid",
    "employmentType": "Full-time",
    "salary": "€70,000 - €90,000"
  }
}
```

---

## Fetch External Job Listings

### `GET /api/top-matches`

Fetch job listings from the external source (Arbeitnow). **No API key required** for read-only access.

#### Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | integer | `1` | Page number for pagination |
| `search` | string | — | Filter by job title, company, or description |
| `location` | string | — | Filter by city or country |
| `remote` | boolean | — | Set to `true` for remote-only jobs |
| `source` | string | `xing` | Data source: `xing` (`xing-raw-data` sheet) or `linkedin` (`ln-raw-data` sheet) |

#### Example

```bash
# Xing (default)
curl "https://myjobtracker0.netlify.app/api/top-matches?page=1&search=QA&location=Germany&remote=true"

# LinkedIn
curl "https://myjobtracker0.netlify.app/api/top-matches?source=linkedin"
```

#### Response — `200 OK`

```json
{
  "jobs": [
    {
      "id": "senior-qa-google",
      "title": "Senior QA Engineer",
      "company": "Google",
      "url": "https://www.arbeitnow.com/jobs/senior-qa-engineer-google",
      "location": "Berlin, Germany",
      "remote": true,
      "workplace": "Remote",
      "employmentType": "Full-time",
      "salary": "€70,000 - €90,000",
      "posted": "2026-06-05T10:00:00Z",
      "tags": ["QA", "Automation", "Selenium"],
      "source": "Arbeitnow"
    }
  ],
  "meta": {
    "total": 1500,
    "page": 1,
    "totalPages": 50,
    "source": "Arbeitnow"
  }
}
```

---

## Error Handling

All errors follow a consistent format:

```json
{
  "error": "Description of what went wrong"
}
```

Common HTTP status codes:

| Status | Meaning |
|--------|---------|
| `200` | Success (duplicate entry) |
| `201` | Created (new entry) |
| `400` | Bad request (missing required fields) |
| `401` | Unauthorized (invalid or missing API key) |
| `500` | Server error |

---

## Rate Limits

This API is hosted on Netlify serverless functions. Reasonable usage is expected. External job listings (Arbeitnow) are cached briefly via React Query on the client side.

---

## Support

For questions or API key requests, contact the repository owner at: [GitHub](https://github.com/imransdet/job-finder-and-tracker)