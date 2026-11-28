# Dingr

The language of Edinburgh Baseball: who plays, and where.

## Language

### The game

**Fixture**:
One game on the calendar. It is either home or away.
_Avoid_: event, session

**Home team**:
The side that bats in the bottom of each inning. On a home **Fixture**, that is our side.
_Avoid_: bottom side

**Away team**:
The side that bats in the top of each inning. On an away **Fixture**, that is our side.
_Avoid_: top side, visitors

**Home**:
A **Fixture** at our ground. Our side is the **Home team**.
_Avoid_: a venue word that says nothing about batting

**Away**:
A **Fixture** at the other club's ground. The other club is the **Home team**.
_Avoid_: a venue word that says nothing about batting

### Showing up

**Availability**:
A person's answer for one **Fixture**: in, maybe, or out. Out covers that **Fixture** only and leaves the rest of the day open.
_Avoid_: signup, blackout, unavailable day

**Slot request**:
A person's ask for a turn during a training.
_Avoid_: signup, availability

### People

**Club role**:
A person's job for the whole club. It stays in place when they also play for a team.
_Avoid_: team role

**Admin**:
A **Club role**. The person runs the app for the whole club. A club manager is an admin.
_Avoid_: player

**Team role**:
A person's job on one team. It does not change their **Club role**.
_Avoid_: club role, admin

**Player**:
A **Team role**. The person plays for that team. A player can also be an **Admin**.
_Avoid_: admin

**Coach**:
A job that is either a **Club role** or a **Team role**. Name the team when the job is only that team. A coach can also be an **Admin** or a **Player**.
_Avoid_: a single job that replaces admin or player
