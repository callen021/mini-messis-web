# Screen inventory: where one player's information is shown

First written as a read-only audit on 17 December 2026 (commit `f79cccd`). Updated the same day
for the changes that followed from it (D153): the child's info page is the single home for who the
child is, skill results are recorded in Training and read in the history, and Team → Positions is
the only positions editor. This document describes the app **after** those changes; Part 3 records
what was decided.

It was made by reading the screens' code and the database rules behind them, not by clicking
through every screen as every role. "Parent" below means a parent whose link to the child a coach
has confirmed; "other parents" means parents on the team who are not this child's. "Coach" covers
coaches and assistants. Trophies, at-home training and the leaderboard exist on soccer teams only.

## Short version

- **Details and Allergies** were drawn on the parent's child page and again on the Contact card.
  They now live only on the card, renamed "[Child]'s info"; the child page links to it.
- **Skill results** were listed in full in two places for a parent. Training → Skill Tests is now
  where a parent records (Home results only); the Full skills history is where everything is read.
- **Positions a player can play** had two editors. The grid under Team → Positions is now the only
  one; the info page shows them read-only.
- **Trophies**, **season stats**, **the streak** and **parents' contacts** each have one full
  screen plus shorter copies elsewhere. Those are summaries that open the full one, and were left.

## Part 1. Every screen, section by section

### 1. The parent's child page (Home, first tab)

Seen by: the child's own parents, and a coach who has a child on the team. Nobody else.

| Section                | What it shows                                                                                                                                                                        | Who can edit here             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Header                 | Child's name (switcher with two or more children), Daily Drills streak in the top corner                                                                                             | Nobody                        |
| Next up / Right now    | The next game or practice: opponent, date, time, place, Today tag; live score during a game                                                                                          | Nobody                        |
| Is (child) going?      | The child's reply to that event, one line per child                                                                                                                                  | Parent, until the game starts |
| (Child) in this game   | The child's position in each period; only while a game is live                                                                                                                       | Nobody                        |
| Snacks                 | Who is bringing snacks to the next event; a team allergy line (no names)                                                                                                             | Parent, on the Snacks page    |
| Trophies               | The five most recent badges, a count, View All                                                                                                                                       | Nobody                        |
| Season                 | Four tiles, for example Goals, Assists, Minutes, Games                                                                                                                               | Nobody                        |
| Skills, personal bests | Only tests with a result: best, latest, trend; link to Full skills history                                                                                                           | Nobody                        |
| Details                | One row, "[Child]'s info", that opens the info page. It carries an "Add details" pill while the birthdate, the shirt size or the allergies answer is missing. Nothing is edited here | Nobody                        |

A parent whose link is not confirmed yet sees Next up, Season and, under the info row, a "waiting
for your coach" row; no Trophies or Skills.

### 2. The child's info page, "[Child]'s info" (`/players/:id`)

This was the Contact card. It is one page for everybody, and it is also **the coach's view of a
player** (Team → Roster → player): what differs is which sections appear. It is the only place
birthdate, shirt size and allergies are shown and edited.

| Section          | What it shows                                                                                                                | Parent                       | Other parents                   | Coach | Who can edit here              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------- | ----- | ------------------------------ |
| Header           | Jersey, name, number, team, "out this game"                                                                                  | Yes                          | Yes                             | Yes   | Nobody                         |
| Parents          | Each contact: name, relationship, phone, email, In app, call / text / email / save buttons, "Share with team parents" switch | All of the child's contacts  | Only contacts the family shared | All   | Parent and coach               |
| Details          | Birthdate, Shirt size                                                                                                        | Yes                          | No                              | Yes   | Parent and coach               |
| Allergies        | Allergen chips, Other, Notes                                                                                                 | Yes                          | No                              | Yes   | Parent and coach               |
| Trophies         | The five most recent badges, View All                                                                                        | No (it is on the child page) | No                              | Yes   | Nobody                         |
| At-home training | Current and longest streak; personal bests on each Daily Drill level                                                         | No                           | No                              | Yes   | Nobody                         |
| Positions        | "Can play" and "Never" as text, and a "Change positions" row to the grid                                                     | No                           | No                              | Yes   | Nobody here (Team → Positions) |

### 3. Team → Roster

| Section               | What it shows                                                                               | Who sees it                                                         | Who can edit here                              |
| --------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------- |
| Players list          | Jersey number, name, parents' first names, Out badge; each row opens the player's info page | Everyone on the team (other parents see only shared parents' names) | Coach: number, name, add, remove (Edit roster) |
| Allergies on the team | One combined line, no names                                                                 | Everyone                                                            | Nobody                                         |
| Team sheet (link)     | Coach only                                                                                  | Coach                                                               | —                                              |

Team → Positions (from Edit roster, or from a player's info page) is the grid of who can play
where: coach only, and the only place it is changed.

### 4. Team sheet (Team → Roster → Team sheet)

Coach only. One table: player, birthdate, shirt size, every parent with phone and email. Read-only,
with copy and CSV. It is the same information as Details and Parents on every info page, laid out
for the whole team.

### 5. Team → Season

| Section | What it shows                                                                                     | Who sees it                                                                                                                             |
| ------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Team    | Played, W-L-D, goals for and against                                                              | Everyone                                                                                                                                |
| Results | Finished games with scores                                                                        | Everyone                                                                                                                                |
| Players | One row per player with every tracked stat for the season; a name opens that player's skills page | Coach: all. Parents: their own child's numbers; other children's too only if the team's "Parents can see stats for" setting is Everyone |

Nobody edits here; the numbers come from saved games.

### 6. A finished game page (`/games/:id`)

| Section                | What it shows about a player                                          | Who sees it                                                                   | Who can edit here                 |
| ---------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------- |
| Awards                 | Coach badges for this game (for example Golden Glove), who holds each | Coach                                                                         | Coach                             |
| Stats (the event list) | Each goal and assist with the player's name                           | Coach: all names. Parents: own child by name, others as "Goal" on an Own team | Coach                             |
| Player stats table     | The same columns as Season, for this game only                        | As Season                                                                     | Nobody (follows the events)       |
| Lineups                | Who played where in each period                                       | Everyone                                                                      | Coach, before and during the game |
| Attendance             | Every player under In, Out or No reply                                | Coach                                                                         | Coach                             |

A practice page has the same Attendance list and, once the practice has started, an Awards section
for Practice MVP showing each player's count so far. Coach only.

### 7. Team → Rotation

Per player: periods or minutes played and where, for the game in progress (or the plan). Coach sees
everyone; a parent on an Own team sees only their own child's row.

### 8. Full skills history (`/players/:id/skills`)

The reading place for skill results.

| Section | What it shows                                                                                               | Parent | Other parents             | Coach | Who can edit here      |
| ------- | ----------------------------------------------------------------------------------------------------------- | ------ | ------------------------- | ----- | ---------------------- |
| Header  | Jersey, name, team                                                                                          | Yes    | Yes                       | Yes   | Nobody                 |
| Skills  | Every active test: best, latest, date, trend, PB mark, result count. A parent has a "Record at home" button | Yes    | A lock and an explanation | Yes   | Coach: Record a result |

Tapping a test opens **that test's page** (`/players/:id/skills/:testId`): Best, Latest and
Sessions tiles (the coach's numbers); a "Home and Coach" card with each source's own best and
latest whenever there are results from home; how to run the test; and the full history with each
result marked Home or Coach. A coach can change or delete coach results there. A parent has a
"Record at home" button that opens Training → Skill Tests.

### 9. Training

| Part                | What it shows about a player                                                                                                                         | Who sees it                              | Who can edit here                        |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------- |
| Streak card (top)   | Current streak, longest, what today needs                                                                                                            | Parent (and a coach for their own child) | Nobody                                   |
| Daily Drills        | Today's drill, levels, the child's best per level, recent scores                                                                                     | Parent                                   | Parent: record and delete scores         |
| "Did you go?"       | Recent practices and games to mark as attended                                                                                                       | Parent                                   | Parent                                   |
| Skill Tests, My kid | The recording place: each test with the Home results only (own best and latest), a link to that test's history, and a row to the Full skills history | Parent                                   | Parent: add, change, delete Home results |
| Skill Tests, Team   | A grid, players by tests, each cell the personal best with a trend arrow                                                                             | Coach                                    | Coach: record a session or one result    |
| Leaderboard         | Every player on the roster: drills this week or month, streak, last period's champion                                                                | Everyone on the team                     | Nobody                                   |

### 10. Trophies

| Screen                             | What it shows                                                                                       | Who sees it                                                 |
| ---------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Trophy Cabinet (a card)            | Five most recent badges, total, View All                                                            | Parent on the child page; coach on the info page            |
| View All (`/players/:id/trophies`) | Every badge of the sport by category, earned in colour with a count, the rest grey; "earned N of M" | Parent and coach. Other parents are refused by the database |
| One badge (a sheet)                | Artwork, what it is, how it is earned, first and last earned, times earned                          | Same as View All                                            |

Nobody edits trophies on these screens. Coach awards are given on the game or practice page; the
rest are automatic.

## Part 2. Everything that appears on more than one screen

| Item                            | Screens it appears on                                                                                                         | Are the copies the same?                                                                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Birthdate, shirt size           | Info page (Details); Team sheet                                                                                               | Info page is the one editable copy. Team sheet: the same values, read-only, whole team. **No longer on the child page**                              |
| Allergies (chips, Other, notes) | Info page                                                                                                                     | One copy. **No longer on the child page**                                                                                                            |
| Allergies, team line            | Roster; Snacks page; snack cards on the child page and game page                                                              | Summarized: combined, no names                                                                                                                       |
| Parents' contacts               | Info page (Parents); Roster rows; Team sheet                                                                                  | Info page is the full, editable one. Roster: first names only. Team sheet: full, read-only, whole team                                               |
| Season stats                    | Child page (four tiles); Team → Season (full row); game page (one game)                                                       | Child page: summarized. Game page: different scope (one game)                                                                                        |
| Minutes or periods played       | Child page tile; Season table; Rotation                                                                                       | Season and tile: same number. Rotation: the current game only                                                                                        |
| Skill results                   | Full skills history and each test's page; child page (Skills); Training → Skill Tests (My kid); Training → Skill Tests (Team) | History: everything, Home and Coach labelled. Child page: summarized. My kid: **Home results only**, for recording. Team grid: the coach's best only |
| Streak                          | Child page (top corner); Training (streak card); Leaderboard (column); info page (At-home training, coach)                    | Corner and leaderboard: the number only. Streak card: full. Info page: current and longest, coach's read-only copy                                   |
| Daily Drill bests               | Training → Daily Drills; info page (Personal bests at home, coach)                                                            | Coach's copy is summarized and read-only                                                                                                             |
| Trophies                        | Child page (cabinet); info page (cabinet, coach); View All; game and practice Awards; Leaderboard (champion)                  | The two cabinets: identical, for different viewers. View All: full. Awards: only coach badges, as an editor. Leaderboard: one badge's holder         |
| Reply to the next event         | Child page (Is … going?); game or practice Attendance (coach); the jersey tag on the Field                                    | Same reply; the parent's control and the coach's list                                                                                                |
| "Out this game"                 | Roster (badge); info page header; Attendance                                                                                  | Same flag, three places                                                                                                                              |
| Positions a player may play     | Team → Positions grid; info page (Positions)                                                                                  | Grid is the one editor. Info page: **read-only**, with a link to the grid                                                                            |
| Positions in a game             | Child page (in this game, while live); Field; game page Lineups; Rotation                                                     | Same lineup; the child page shows one child's slice                                                                                                  |
| Jersey number and name          | Every screen above                                                                                                            | Identical; this is the label, not a duplicate to remove                                                                                              |

## Part 3. One home for each item (as decided, D153)

The rule: **one screen owns each item and is the only place it can be edited; other screens show
at most a one-line summary that opens the owner.**

| Item                             | Single home                                        | What the other screens do                                                                                                                                                  |
| -------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Birthdate, shirt size, allergies | **The child's info page**, for parents and coaches | The child page has one row that opens it, with an "Add details" pill while anything is missing. Team sheet stays as the coach's printable roll-up; team allergy lines stay |
| Parents' contacts                | The child's info page                              | Roster keeps first names as the summary; the child page has the link                                                                                                       |
| Season stats                     | Team → Season                                      | Child page tiles are the summary and open Season                                                                                                                           |
| Skill results, reading           | Full skills history (and each test's page)         | Child page keeps its short list with the link. Training → Skill Tests links to it from every test and from the foot of the list                                            |
| Skill results, recording at home | Training → Skill Tests (My kid)                    | The history and each test's page have a "Record at home" button that opens it                                                                                              |
| Streak, Daily Drill bests        | Training                                           | The corner number and the leaderboard column are summaries. The coach's read-only copy on the info page stays: it is the only way a coach sees one child's streak          |
| Trophies                         | View All                                           | Both cabinets are the five-badge summary                                                                                                                                   |
| Positions a player may play      | Team → Positions grid                              | The info page shows them read-only with a link                                                                                                                             |
| Reply, Out flag, lineup          | The game or practice page                          | Summaries elsewhere                                                                                                                                                        |

### What changed from the first version of this audit

The first version recommended the opposite for item 1: keep Details and Allergies on the child
page for parents and hide them on the card. The decision went the other way, so that parents and
coaches look at, and edit, the same page, and no section is hidden by role. Items 2 and 3 were
done as recommended.

### Still two copies, by choice

- The coach's At-home training section on the info page repeats the streak and drill bests from
  Training, because a coach has no Training view of someone else's child.
- The Trophy Cabinet is on the child page for parents and on the info page for coaches.
