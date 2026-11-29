# Lineup

Set Lineup lets a coach type nine of ours and nine opponent names, save, and reopen the same names. A save failure leaves the previous lineup on the page and in the database.

## Sub-features

- `ours-nine` nine home batting slots can be filled and saved.
- `opponent-nine` nine opponent name fields round-trip into the opponent order.
- `save-keep` a save failure does not wipe existing `game_lineups` rows or the form.

## How to get to it (user POV)

- From a fixture, choose Set Lineup (admin event lineup).
- Open `/admin/events/[id]/lineup`.

## Driving it with the browser

Preconditions:

- `bin/doctor` reports `ok`.
- Signed in as a club admin or team coach via `/dev-login`.
- A game event exists. Note its id.

- **Open editor.** Go to `http://127.0.0.1:3000/admin/events/<id>/lineup`. Home slots and an opponent tab are visible.
- **Type opponent nine.** Fill nine opponent name fields. Do not rely on "they will set it".
- **Save.** Choose `Save Our Lineup` (and the opponent save control if it is separate). Stay on the page.
- **Reopen.** Reload the lineup URL. The nine opponent names are still there. Screenshot `lineup-opponent.png`.
- **Save failure.** If a save errors, the form still shows the previous names and the database still has the previous `game_lineups` rows.

## Gotchas

- Delete-all-then-insert wipes on a failed insert. Proof is the rows after a forced failure, not a green toast.
- Opponent names must round-trip into `opponentBattingOrder` used by scoring. A tab that only displays a message is a fail.
- Shared club: use distinctive names (`Verify Opp 1` …) and restore after.
