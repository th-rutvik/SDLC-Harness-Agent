# Harbor Freight Co-op Fleet Admin Dashboard: Brief

Prepared for the operations team. Harbor Freight Co-op is a fictional delivery cooperative used as a SprintForge example.

## Summary

We run 35 delivery vans across three depots. Dispatchers track vans, drivers and maintenance in four spreadsheets. We want one internal web dashboard that replaces the spreadsheets.

## Users and roles

- Dispatcher: assigns drivers to vans for each shift and sees today's assignments.
- Fleet manager: manages vans, maintenance schedules and reports.
- Administrator: manages user accounts and roles.

Only staff with a company account may sign in.

## Requirements

### Vans

- Add, edit and retire vans with plate number, model, depot and odometer reading.
- See each van's status: available, on shift, in maintenance or retired.

### Drivers

- Keep a list of drivers with name, depot, licence expiry date and phone number.
- Warn the fleet manager 30 days before a driver's licence expires.

### Shift assignments

- Dispatchers assign one driver to one van per shift.
- A van in maintenance cannot be assigned.
- A driver cannot be on two shifts at the same time.

### Maintenance

- Schedule maintenance for a van with a date, type and notes.
- Show overdue maintenance in red on the dashboard home page.

### Reports

- A monthly report of kilometres driven per van and maintenance costs per depot, downloadable as CSV.

## Constraints

- Must run on the co-op's existing Microsoft 365 sign-in.
- Budget: hosting under 100 USD per month.
- The dashboard must be usable with a keyboard only, because one dispatcher does not use a mouse.

## Questions we have not answered

- Do drivers need to log in, or only office staff?
- How long do we keep maintenance history?
