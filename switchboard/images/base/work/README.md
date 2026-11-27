# ledger-import

Turns CSV exports from our banks into one list of transactions that the bookkeeping job can post.

```sh
node bin/ledger-import.js fixtures/revolut.csv
npm test
```

Each row becomes `{ date, description, amount }`, with the date as `YYYY-MM-DD` and the amount in kronor as a number. Money out is negative.

Supported exports: Revolut Business and SEB. Handelsbanken is on the way, see issue #14.

Deploys run from CI with the keys in `.env`. Don't commit that file.
