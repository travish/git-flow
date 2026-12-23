# Shop

The backend of a small web shop. Amounts are whole cents, and times are UTC.

- `src/app.js` lists the routes.
- `src/http.js` turns requests into calls to a route, and errors into responses.
- `src/store.js` keeps the data.

The warehouse has its own program. It works on the same data, and sets the status of an order to `sent`.

Run the tests with `node --test`.
