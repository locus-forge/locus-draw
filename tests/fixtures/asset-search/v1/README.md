# Frozen asset-search benchmark v1

`benchmark.json` is copied byte-for-byte from the accepted retrieval
contract. Its SHA-256 is
`c721577bdffc3062ac4f120409d1fbfabb4cb3374e37e56081aa182f76c01fd6`.

The frozen input retains 48 historical queries. The current benchmark runs only
the 24 English intents, twelve each for core and trading. It requires at least
18 first choices, 21 top-three hits and ten top-three hits per pack. The
reciprocal-rank threshold remains 80%. This measures retrieval on these
specific inputs. Verify coverage and placement separately for all ten packs.
