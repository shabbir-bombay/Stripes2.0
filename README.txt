STRIPES 2.0 - CAMPUS CART RIDE APP
Senior Project, University of the Pacific
Shabbir Murtaza (backend) and Khaled Omar (frontend)

========================================================================
1. WHAT IT IS
========================================================================

STRIPE is the University of the Pacific's free night-time escort service.
Stripes 2.0 replaces the text-message request process with a web app:

  - Students request a ride between campus stops, see where their ride
    is in the queue, follow the cart on a map, and can cancel.
  - Drivers start a shift on a cart, claim waiting rides, start and
    complete them, and share the cart's location.
  - Admins switch the service on or off (or let it follow set hours),
    and manage carts, users, service hours and penalty points.

It is one Next.js web app (pages and API together) with a PostgreSQL
database. It runs in any modern browser on a phone or a computer.

========================================================================
2. WHERE TO FIND IT
========================================================================

Use it in a web browser (live on AWS, nothing to install):
  https://d1vbdzvx7w5kbd.cloudfront.net

  - Sign up with a @pacific.edu or @u.pacific.edu email address. A
    6-digit code is emailed from no-reply@verificationemail.com (check
    the junk folder); enter it to finish signing up.
  - New accounts are student accounts. Driver and admin accounts are
    made by the service's admin, so to see those screens without
    asking us, run the app on your own computer (section 5), which
    comes with sample accounts for every role.
  - Rides can be requested only while the service is open (the admin
    sets the hours).

Source code (GitHub):
  https://github.com/shabbir-bombay/Stripes2.0

Download everything as a ZIP (code and documents):
  https://github.com/shabbir-bombay/Stripes2.0/archive/refs/heads/main-app.zip

To run it on your own computer instead, follow section 5. Setup takes
about 10 minutes.

========================================================================
3. PROJECT DOCUMENTS
========================================================================

All project documents are in the  docs/reports/  folder, in the ZIP and
on GitHub:
  https://github.com/shabbir-bombay/Stripes2.0/tree/main-app/docs/reports

  Requirements Analysis Document ..... RAD - Stripe 2.0.docx
  System Design Document ............. Initial System Design Document.docx
  Test or Evaluation Plan Document ... Initial Test or Evaluation Plan Document.docx
  Project poster ..................... Stripes-2.0-Poster.pptx
  Earlier deck (first version) ....... STRIPE 3.pptx
  Course memos ....................... Curiosity Memo 1-3,
                                       Connection Investigation,
                                       Connection Memo 4-6,
                                       Creating Value Memo 7-8,
                                       Creating Value Reflection

We removed our email addresses from the copies in the repository.

Two technical references are in the main folder:
  README.md   developer notes, including how to deploy to AWS
  API.md      every API endpoint the app provides

========================================================================
4. WHAT YOU NEED
========================================================================

  - Windows, macOS or Linux
  - Node.js 22.18 or newer          https://nodejs.org  (the LTS version)
  - PostgreSQL 16                   https://www.postgresql.org/download/
  - An internet connection, for installing packages and loading the
    campus map

Check Node.js with:   node --version

PostgreSQL install notes:
  Windows: use the installer from postgresql.org. It asks you to choose
           a password for the "postgres" user; remember it for step 3.
  macOS:   brew install postgresql@16
           brew services start postgresql@16

========================================================================
5. HOW TO BUILD AND RUN
========================================================================

Run these in a terminal (Windows: Command Prompt or PowerShell; macOS:
Terminal), inside the project folder (the unzipped Stripes2.0-main-app
folder, or your clone).

Step 1. Install the packages

    npm install

  Newer versions of npm may warn that install scripts were blocked.
  That is fine; the steps below still work.

Step 2. Create the settings file

    Windows:   copy .env.example .env
    macOS:     cp .env.example .env

Step 3. Edit .env in any text editor and set two values

  DATABASE_URL - where the database is:
    Windows (installer):
      DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/stripes_app"
    macOS (Homebrew), using your Mac user name:
      DATABASE_URL="postgresql://YOUR_MAC_USER@localhost:5432/stripes_app"

  AUTH_SECRET - any random text of 32 or more characters. To make one:
      node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
    then paste the output between the quotes:
      AUTH_SECRET="paste-it-here"

  Leave everything else in .env as it is. Sign-in works without the
  optional Amazon Cognito and push-alert settings.

Step 4. Create the database tables

    npm run db:migrate

  This also creates the "stripes_app" database if it does not exist.

Step 5. Add sample data (4 accounts, 2 carts and 192 campus stops)

    npm run db:seed

Step 6. Start the app

    npm run dev

  Then open  http://localhost:3000  in a browser.
  Press Ctrl+C in the terminal to stop it.

  Next time, only "npm run dev" is needed (PostgreSQL must be running).

========================================================================
6. TRYING IT OUT
========================================================================

Sample accounts. All use the password  stripes-dev

  Admin     admin@pacific.edu
  Driver    driver1@pacific.edu    (call sign "Tiger 1")
  Driver    driver2@pacific.edu    (call sign "Tiger 2")
  Student   student@u.pacific.edu

New accounts can be made on the Sign up page. Only @pacific.edu and
@u.pacific.edu addresses are accepted.

IMPORTANT: a new install starts with the service CLOSED, because no
service hours are set yet. Turn it on first, or students cannot request
rides:

  1. Sign in as admin@pacific.edu.
  2. On the Service board, under "Service", set Mode to "On".

Then try a full ride. Use two different browsers, or one normal window
and one private window, so you can be signed in as two people at once:

  1. Student: sign in as student@u.pacific.edu, request a ride from one
     stop to another, and watch its status.
  2. Driver:  sign in as driver1@pacific.edu, choose a cart and press
     "Start shift", then "Claim ride" on the waiting request.
  3. Driver:  press "I'm on my way", "I've arrived", "Start ride" and
     finally "Complete ride".
  4. The student's screen updates at each step. The student can cancel
     the ride until it starts, and sees it afterwards in their history.

The browser may ask to share your location. Allow it on the driver
screen so the cart appears on the student's map.

To set opening hours instead of switching the service on by hand, use
the admin "Service hours" page and set Mode to "Automatic".

Password reset: without Amazon Cognito, the reset code is printed in the
terminal running the app, not emailed.

========================================================================
7. RUNNING THE TESTS
========================================================================

    npm test

This runs 115 automated tests of the server logic (ride rules, service
hours, sign-in, input checks and more). They do not need the database.
The same tests run on GitHub on every change. The Test or Evaluation Plan
document is in docs/reports/ (section 3).

========================================================================
8. IF SOMETHING GOES WRONG
========================================================================

"Authentication failed" or "Can't reach database server" in step 4
  PostgreSQL is not running, or DATABASE_URL in .env has the wrong user
  name or password. On Windows, check that the PostgreSQL service is
  running (Services app).

"Port 3000 is already in use"
  Another program is using port 3000. Stop it, or run on another port:
      npm run dev -- -p 3001
  and open http://localhost:3001

Students see that the service is closed
  Sign in as the admin and set the service Mode to "On" (section 6).

The map is blank
  The map loads from OpenStreetMap, so check your internet connection.

"node" or "npm" is not recognized
  Install Node.js (section 4), then open a new terminal window.
