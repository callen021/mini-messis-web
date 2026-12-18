import { type Browser, type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test';

/**
 * The full coach + parent flow from docs/BUILD-PROMPT.md §7, against a LOCAL Supabase
 * (`npx supabase start` with email confirmations off, see supabase/config.toml). Two browser
 * contexts with their own storage: the coach signs up, builds the team, schedules and runs a game;
 * the parent signs up in parallel, joins by code, waits for approval and watches the score move.
 *
 * Skipped (not failed) when the dev server is not pointed at a local Supabase, so the smoke tests
 * still run with the CI placeholder env.
 */

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? '';
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(SUPABASE_URL);
const PASSWORD = 'playwright-pass-1';
const PLAYERS = ['Ava', 'Ben', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'];
/** Open a Library category if it is closed (D139: closed to start, remembered on the device). */
async function openCategory(page: Page, name: string) {
  const head = page.locator('.libcathead').filter({ hasText: name });
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
}

/**
 * The 20:00 game clock, running, with at least a few seconds gone. Any later time counts: a slow
 * machine (CI, or a retry with tracing on) reaches this line well after 19:50.
 */
const RUN_A_WHILE = /(19:[0-4]\d|19:5[0-6]|1[0-8]:\d\d) left, running/;

/**
 * Resolves once the page's Realtime channel is listening for database changes. A change made while
 * the channel is still joining is never delivered, so a test that waits for a live update waits
 * for this first. Call it before the navigation that opens the socket.
 */
function realtimeReady(page: Page): Promise<void> {
  return new Promise((resolve) => {
    page.on('websocket', (ws) => {
      ws.on('framereceived', (frame) => {
        if (typeof frame.payload === 'string' && frame.payload.includes('Subscribed to PostgreSQL'))
          resolve();
      });
    });
  });
}

/** The demo coach from supabase/seed.sql, a platform admin (team creation is admin-only, D48). */
const ADMIN_COACH = { email: 'coach@example.com', password: 'password123' };
/** Team-setup controls save a moment after the tap (D88); wait for the request before reloading. */
const teamSaved = (page: Page) =>
  page.waitForResponse((r) => r.url().includes('/rest/v1/teams') && r.request().method() === 'PATCH');

test.describe('coach and parent flows', () => {
  test.skip(!LOCAL, 'needs VITE_SUPABASE_URL pointing at a local Supabase (npx supabase start)');
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(180_000);

  let coachCtx: BrowserContext;
  let parentCtx: BrowserContext;
  let danaCtx: BrowserContext;
  let coach: Page;
  let parent: Page;
  /** A parent who joins with approval off (D91). */
  let danaPage: Page;
  /** Dana's page is listening for live changes (D92). */
  let danaLive: Promise<void> = Promise.resolve();
  const run = Date.now().toString(36);
  const parentEmail = `parent-${run}@example.com`;
  const teamName = `Strikers ${run}`;
  let joinCode = '';
  /** The player left on the bench once the clock-mode starters are set (D70 tests). */
  let benchPlayer = '';
  /** The formation at kickoff of the clock game, before the mid-game change (D108). */
  let kickoffFormation = '';

  test.beforeAll(async ({ browser }) => {
    [coachCtx, coach] = await fresh(browser);
    [parentCtx, parent] = await fresh(browser);
  });
  test.afterAll(async () => {
    await coachCtx?.close();
    await parentCtx?.close();
    await danaCtx?.close();
  });

  test('a new sign-up without a team is told to ask the coach for an invite link', async () => {
    const [ctx, page] = await fresh(coach.context().browser() as Browser);
    await signUp(page, 'Wandering Wes', `wes-${run}@example.com`);
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome' })).toBeVisible();
    await expect(page.getByText('Ask your coach for an invite link')).toBeVisible();
    await expect(page.getByRole('link', { name: /Create a team/ })).toHaveCount(0);
    await page.goto('/create-team');
    await expect(page).toHaveURL(/\/welcome$/);
    await ctx.close();
  });

  test('the coach (a platform admin, seeded locally) signs in', async () => {
    await coach.goto('/signin');
    await coach.getByLabel('Email').fill(ADMIN_COACH.email);
    await coach.getByLabel('Password').fill(ADMIN_COACH.password);
    await coach.getByRole('button', { name: 'Sign in' }).click();
    await expect(coach).toHaveURL(/\/field$/, { timeout: 20_000 });
  });

  test('coach creates a soccer team and gets the Field', async () => {
    // Team creation is platform-admin only (D48): the seeded coach is one.
    await coach.goto('/create-team');
    await expect(coach.getByRole('heading', { level: 1, name: 'Create a team' })).toBeVisible();
    await coach.getByLabel('Team name').fill(teamName);
    await coach.getByRole('button', { name: /^Soccer/ }).click();
    await coach.getByRole('button', { name: 'Create team' }).click();
    await expect(coach).toHaveURL(/\/field$/);
    // a coach's Field title is the editable team name (role textbox), not a heading
    await expect(coach.getByRole('textbox', { name: 'Team name' })).toHaveText(teamName);
  });

  test('a new team starts on the clock with red jerseys (D87); the coach switches to periods for the period-mode flows', async () => {
    // clock mode: one card of starters instead of period cards
    await expect(coach.getByRole('heading', { level: 2, name: 'Starters' })).toBeVisible();
    await coach.goto('/settings/team');
    const group = coach.getByRole('radiogroup', { name: 'Track playing time by' });
    await expect(group.getByRole('radio', { name: 'Clock' })).toHaveAttribute('aria-checked', 'true');
    await expect(coach.getByText('#E22400')).toHaveCount(4); // striker, midfield, defense, goalkeeper
    const saved = teamSaved(coach);
    await group.getByRole('radio', { name: 'Periods' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Playing time by periods' })).toBeVisible();
    await saved;
    await coach.goto('/field');
    await expect(coach.locator('.qcard')).toHaveCount(4);
  });

  test('coach adds eight players on the roster', async () => {
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    // staff controls sit behind Edit roster (D57)
    await coach.getByRole('button', { name: 'Edit roster' }).click();
    for (const [i, name] of PLAYERS.entries()) {
      await coach.getByRole('button', { name: 'Add player' }).first().click();
      const sheet = coach.getByRole('dialog', { name: 'Add player' });
      await sheet.getByLabel('First name').fill(name);
      await sheet.getByLabel('Jersey number (optional)').fill(String(i + 1));
      await sheet.getByRole('button', { name: 'Add player' }).click();
      await expect(sheet).toBeHidden();
      await expect(coach.getByRole('textbox', { name: 'Player name' }).nth(i)).toHaveValue(name);
    }
    await expect(coach.getByRole('textbox', { name: 'Player name' })).toHaveCount(PLAYERS.length);
    await coach.getByRole('button', { name: 'Done' }).click();
    // the directory view: one row per player, no inputs
    await expect(coach.getByRole('textbox', { name: 'Player name' })).toHaveCount(0);
    await expect(coach.locator('.group').getByRole('link', { name: /Ava/ })).toBeVisible();
  });

  test('the bench is a queue: roster order, two bench taps swap places, the order survives a reload (D79)', async () => {
    await coach.goto('/field');
    const card = coach.locator('.qcard').first();
    const names = () => card.locator('.bslot .shirt .name').allTextContents();
    await expect(card.locator('.bslot')).toHaveCount(PLAYERS.length);
    expect((await names()).map((n) => n.toLowerCase())).toEqual(PLAYERS.map((n) => n.toLowerCase()));
    // Ava (leftmost, next in line) and Cal change places
    await card.locator('.bslot .shirt').nth(0).click();
    await card.locator('.bslot .shirt').nth(2).click();
    // two in line on the bench: the button swaps their places (D113)
    await card.getByRole('button', { name: 'Swap places in line' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'swap places in line' })).toBeVisible();
    await expect(card.locator('.bslot .shirt .name').nth(0)).toHaveText('Cal', { ignoreCase: true });
    await expect(card.locator('.bslot .shirt .name').nth(2)).toHaveText('Ava', { ignoreCase: true });
    await coach.reload();
    await expect(coach.locator('.qcard').first().locator('.bslot .shirt .name').nth(0)).toHaveText('Cal', {
      ignoreCase: true,
    });
    // the other cards keep their own queues
    await expect(coach.locator('.qcard').nth(1).locator('.bslot .shirt .name').nth(0)).toHaveText('Ava', {
      ignoreCase: true,
    });
    // a bench player who goes on leaves the queue and the gap closes
    const first = coach.locator('.qcard').first();
    await first.locator('.bslot .shirt').nth(0).click(); // Cal
    await first.locator('.slot .shirt.open').first().click();
    await expect(first.locator('.bslot')).toHaveCount(PLAYERS.length - 1);
    await expect(first.locator('.bslot .shirt .name').nth(0)).toHaveText('Ben', { ignoreCase: true });
    // put the queue back to roster order for the tests that follow
    await first.locator('.slot .shirt').first().click();
    await coach.getByRole('button', { name: 'Open the spot' }).first().click();
    await expect(first.locator('.bslot .shirt .name').last()).toHaveText('Cal', { ignoreCase: true });
  });

  test('one period in period mode: a single card called Game and a Rotation column headed Game (D97)', async () => {
    await coach.goto('/settings/team');
    const dec = coach.getByRole('button', { name: /Decrease (Quarters|Halves|Periods)/ });
    // the count change also resizes the template through save_lineups; wait for that before reloading
    const synced = () => coach.waitForResponse((r) => r.url().includes('/rpc/save_lineups'));
    let saved = synced();
    await dec.click(); // 4 → 3
    await dec.click(); // 3 → 2
    await dec.click(); // 2 → 1
    await expect(coach.getByRole('group', { name: 'Periods' })).toContainText('1');
    await expect(coach.getByText('One field card for the whole game')).toBeVisible();
    await expect(coach.getByText(/1 half|1 quarter|halfs/)).toHaveCount(0);
    await saved;
    await coach.goto('/field');
    await expect(coach.locator('.qcard')).toHaveCount(1);
    await expect(coach.getByRole('heading', { level: 2, name: 'Game' })).toBeVisible();
    await expect(coach.getByText(/one period/)).toBeVisible();
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Rotation' }).click();
    await expect(coach.locator('.qlab').first()).toHaveText('Game');
    await expect(coach.getByText(/1 half|1 quarter|halfs/)).toHaveCount(0);
    // back to four quarters for the flows that follow
    await coach.goto('/settings/team');
    const inc = coach.getByRole('button', { name: /Increase (Quarters|Halves|Periods)/ });
    saved = synced();
    await inc.click();
    await inc.click();
    await inc.click();
    await expect(coach.getByRole('group', { name: 'Quarters' })).toContainText('4');
    await saved;
    await coach.goto('/field');
    await expect(coach.locator('.qcard')).toHaveCount(4);
  });

  test('Field empty state at 375px: open jerseys show the code and a plus, never "Select" (D63)', async () => {
    await coach.setViewportSize({ width: 375, height: 760 });
    await coach.goto('/field');
    const first = coach.locator('.qcard').first();
    await expect(first.locator('.shirt.open')).toHaveCount(7);
    await expect(coach.getByText('Select')).toHaveCount(0);
    const shirt = first.locator('.shirt.open').first();
    await expect(shirt.locator('.code')).toHaveText(/^[A-Z]{1,4}$/);
    await expect(shirt.locator('.plus')).toBeVisible();
    // the code sits inside the shirt box
    const box = await shirt.boundingBox();
    const code = await shirt.locator('.code').boundingBox();
    expect(box && code && code.x >= box.x - 1 && code.x + code.width <= box.x + box.width + 1).toBe(true);
    // the bench row is readable above the sticky action bar
    const bench = coach.locator('.benchrow').last();
    await bench.scrollIntoViewIfNeeded();
    const benchBox = await bench.boundingBox();
    const bar = await coach.locator('.actionbar').boundingBox();
    expect(benchBox && bar && benchBox.y + benchBox.height <= bar.y + 1).toBe(true);
    await coach.setViewportSize({ width: 412, height: 915 });
  });

  test('coach auto-fills every period on the Field', async () => {
    await coach.goto('/field');
    const cards = coach.locator('.qcard');
    await expect(cards.first().locator('.slot .shirt')).toHaveCount(7); // the bench row holds the other eight
    // every card has its own Auto-fill; the sticky toolbar's fills all periods at once
    await coach.locator('.actionbar').getByRole('button', { name: 'Auto-fill' }).click();
    await expect(coach.getByRole('status').filter({ hasText: /jerseys filled/ })).toBeVisible();
    await expect(cards.first().locator('.shirt.open')).toHaveCount(0);
    await expect(cards.last().locator('.shirt.open')).toHaveCount(0);
  });

  test('eligible positions: Positions from Edit roster, Hal never in goal, Auto-fill honours it and flags a spot nobody can take (D117)', async () => {
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    await coach.getByRole('button', { name: 'Edit roster' }).click();
    await coach.getByRole('button', { name: 'Positions' }).click();
    await expect(coach).toHaveURL(/\/team\/positions$/);
    await expect(coach.getByRole('columnheader', { name: 'Goalie' })).toBeVisible();
    await coach.getByRole('button', { name: 'Hal Goalie: can play' }).click();
    await expect(coach.getByRole('button', { name: 'Hal Goalie: never' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    // it survives a reload
    await coach.reload();
    await expect(coach.getByRole('button', { name: 'Hal Goalie: never' })).toBeVisible();
    // the player's info page shows the same, read-only, with the way back to the grid (D153)
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    await coach.locator('.group').getByRole('link', { name: /Hal/ }).click();
    await expect(coach.locator('.row').filter({ hasText: 'Never' })).toContainText('Goalie');
    await expect(coach.locator('.row').filter({ hasText: 'Can play' })).toContainText('Forward');
    await expect(coach.getByRole('button', { name: /Goalie|Forward/ })).toHaveCount(0);
    await coach.getByRole('link', { name: /Change positions/ }).click();
    await expect(coach).toHaveURL(/\/team\/positions$/);
    await expect(coach.getByRole('button', { name: 'Hal Goalie: never' })).toBeVisible();
    await coach.getByRole('button', { name: 'Hal', exact: true }).click();
    await expect(coach).toHaveURL(/\/players\/[0-9a-f-]+$/);
    // Auto-fill never puts Hal in goal
    await coach.goto('/field');
    await coach.locator('.actionbar').getByRole('button', { name: 'Clear' }).click();
    await coach.getByRole('dialog').getByRole('button', { name: 'Clear positions' }).click();
    await coach.locator('.actionbar').getByRole('button', { name: 'Auto-fill' }).click();
    await expect(coach.getByRole('status').filter({ hasText: /jerseys filled/ })).toBeVisible();
    await expect(coach.getByRole('button', { name: /^GOALIE: Hal/ })).toHaveCount(0);
    await expect(coach.locator('.qcard .shirt.open')).toHaveCount(0);
    // nobody may keep goal: the spot stays open and the message says so
    await coach.goto('/team/positions');
    for (const name of PLAYERS.filter((n) => n !== 'Hal')) {
      await coach.getByRole('button', { name: `${name} Goalie: can play` }).click();
      await expect(coach.getByRole('button', { name: `${name} Goalie: never` })).toBeVisible();
    }
    await coach.goto('/field');
    await coach.locator('.actionbar').getByRole('button', { name: 'Clear' }).click();
    await coach.getByRole('dialog').getByRole('button', { name: 'Clear positions' }).click();
    await coach.locator('.actionbar').getByRole('button', { name: 'Auto-fill' }).click();
    await expect(
      coach.getByRole('status').filter({ hasText: 'GK, GK, GK, GK left open · nobody eligible' }),
    ).toBeVisible();
    await expect(coach.locator('.qcard .shirt.open')).toHaveCount(4);
    // by hand it is never blocked: the open keeper spot takes a bench player
    await coach.locator('.qcard').first().locator('.shirt.open').click();
    await coach.locator('.qcard').first().locator('.bslot .shirt').first().click();
    await expect(coach.locator('.qcard').first().locator('.shirt.open')).toHaveCount(0);
    // everyone back to can play, and the plan filled again for the flows that follow
    await coach.goto('/team/positions');
    for (const name of PLAYERS) {
      await coach.getByRole('button', { name: `${name} Goalie: never` }).click();
      await expect(coach.getByRole('button', { name: `${name} Goalie: can play` })).toBeVisible();
    }
    await coach.goto('/field');
    await coach.locator('.actionbar').getByRole('button', { name: 'Auto-fill' }).click();
    await expect(coach.getByRole('status').filter({ hasText: /jerseys filled/ })).toBeVisible();
    await expect(coach.locator('.qcard .shirt.open')).toHaveCount(0);
  });

  test('coach schedules a game from the Schedule tab', async () => {
    await coach.goto('/games');
    await expect(coach.getByRole('heading', { level: 1, name: 'Schedule' })).toBeVisible();
    await coach.getByRole('button', { name: 'Add' }).click();
    const choose = coach.getByRole('dialog', { name: 'Add to the schedule' });
    await choose.getByRole('button', { name: 'New game' }).click();
    const sheet = coach.getByRole('dialog', { name: 'New game' });
    await sheet.getByLabel('Opponent').fill('Tigers');
    await sheet.getByLabel('Start time (optional)').fill('09:30');
    await sheet.getByLabel('Location / field (optional)').fill('Riverside Community Park, Field 3');
    await sheet.getByLabel('Address (optional)').fill('1200 Example Parkway, Springfield');
    await sheet.getByRole('radio', { name: 'Home' }).click();
    await sheet.getByRole('button', { name: 'Save for later' }).click();
    await expect(sheet).toBeHidden();
    await expect(coach.getByText('vs Tigers')).toBeVisible();
    await expect(coach.getByText('Today')).toBeVisible();
  });

  test('coach reads the join code from Members', async () => {
    await coach.goto('/settings/members');
    const code = coach.getByLabel(/^Join code/);
    await expect(code).toBeVisible();
    joinCode = (await code.textContent())?.trim() ?? '';
    expect(joinCode).toMatch(/^[A-Z2-9]{8}$/);
    // approval is off by default (D91); this run keeps the approval flow (D49) under test by turning it on
    const approve = coach.getByRole('switch', { name: 'Approve new parents before they join' });
    await expect(approve).toHaveAttribute('aria-checked', 'false');
    await approve.click();
    await expect(approve).toHaveAttribute('aria-checked', 'true');
    await expect(coach.getByRole('status').filter({ hasText: 'wait for your approval' })).toBeVisible();
  });

  test('parent opens the invite link, creates an account, picks a child and waits for approval', async () => {
    // signed out: the one-screen join (D49)
    await parent.goto(`/join/${joinCode}`);
    await expect(parent.getByRole('heading', { level: 1 })).toContainText(teamName);
    await parent.getByLabel('Your name').fill('Parent Pat');
    await parent.getByLabel('Email').fill(parentEmail);
    await parent.getByLabel('Password').fill(PASSWORD);
    await parent.getByRole('switch', { name: 'Ava is my child' }).click();
    await parent.getByLabel('Mobile number').fill('(555) 010-0001');
    await parent.getByRole('button', { name: 'Create account and join' }).click();
    await expect(parent.getByRole('heading', { level: 1, name: 'Almost in' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(parent.getByText('Pending')).toBeVisible();
  });

  test('a signed-in user who opens the link goes straight to the child picker', async () => {
    await parent.goto(`/join/${joinCode}`);
    await expect(parent.getByRole('heading', { level: 1 })).toContainText(teamName);
    await expect(parent.getByLabel('Email')).toHaveCount(0);
    await expect(parent.getByRole('switch', { name: 'Ava is my child' })).toBeVisible();
    await expect(parent.getByRole('button', { name: 'Ask to join' })).toBeVisible();
    await parent.goto('/pending');
    await expect(parent.getByRole('heading', { level: 1, name: 'Almost in' })).toBeVisible();
  });

  test('a typed code opens the same screen', async () => {
    const [ctx, page] = await fresh(parent.context().browser() as Browser);
    await signUp(page, 'Typing Tess', `tess-${run}@example.com`);
    await page.getByLabel('Join code').fill(joinCode);
    await page.getByRole('button', { name: 'Join team' }).click();
    await expect(page).toHaveURL(new RegExp(`/join/${joinCode}$`));
    await expect(page.getByRole('heading', { level: 1 })).toContainText(teamName);
    await expect(page.getByRole('button', { name: 'Ask to join' })).toBeVisible();
    await ctx.close();
  });

  test('coach approves the parent; the parent gets in without reloading', async () => {
    await coach.reload();
    await expect(coach.getByText('Parent Pat')).toBeVisible();
    await coach.getByRole('button', { name: 'Approve…' }).click();
    const sheet = coach.getByRole('dialog', { name: 'Approve Parent Pat' });
    await expect(sheet.getByRole('switch', { name: 'Ava is their child' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await sheet.getByRole('button', { name: 'Approve as parent' }).click();
    await expect(sheet).toBeHidden();
    // the member row (a button for coaches) now carries the Parent badge
    await expect(coach.getByRole('button', { name: /Parent Pat/ })).toContainText('Parent');
    // Realtime on the parent's own membership row flips the pending page into the app, on
    // the child's tab (D53).
    await expect(parent).toHaveURL(/\/home$/, { timeout: 15_000 });
  });

  test("the parent's first tab is their child: next event, positions, season, skills, details", async () => {
    const nav = parent.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Ava' })).toBeVisible();
    await expect(nav.getByRole('link')).toHaveCount(6); // Ava, Field, Team, Schedule, Training + gear
    await expect(parent.getByRole('heading', { level: 1, name: 'Ava' })).toBeVisible();
    await expect(parent.getByText('Next up')).toBeVisible();
    await expect(parent.getByRole('link', { name: /vs Tigers/ })).toBeVisible();
    // nothing about the next game's lineup on Home (D145)
    await expect(parent.getByText('Ava in the next game')).toHaveCount(0);
    // no skill result yet: no Skills section at all (D148)
    // nothing filled in yet: the row to Ava's info asks for it (D153)
    await expect(parent.getByRole('link', { name: /Ava’s info/ })).toContainText('Add details');
    await expect(parent.getByText('Personal bests', { exact: false })).toHaveCount(0);
    await expect(parent.getByRole('link', { name: 'Full skills history' })).toHaveCount(0);
    // who the child is lives on their info page: the child page ends with one row to it (D153)
    await expect(parent.getByLabel('Shirt size')).toHaveCount(0);
    await expect(parent.getByRole('group', { name: 'Ava’s allergies' })).toHaveCount(0);
    await expect(parent.getByRole('link', { name: /Ava’s info/ })).toHaveCount(1);
    await expect(parent.locator('.app-main .row').last()).toContainText('Ava’s info');
    // every heading sits the same distance under whatever ends the section before it
    const gaps = await parent
      .locator('.app-main .section')
      .evaluateAll((els) =>
        els
          .filter((el) => el.previousElementSibling)
          .map((el) =>
            Math.round(
              el.getBoundingClientRect().top -
                (el.previousElementSibling as Element).getBoundingClientRect().bottom,
            ),
          ),
      );
    expect(gaps.length).toBeGreaterThan(2);
    expect(new Set(gaps).size, gaps.join(' ')).toBe(1);
    await expect(parent.getByRole('link', { name: 'Whole team rotation' })).toHaveCount(0);
  });

  test('the bottom bar ends exactly at the bottom of the window on every tab, with the page never shifted; Settings → Screen check agrees (D150)', async () => {
    const nav = parent.getByRole('navigation', { name: 'Main' });
    const measure = () =>
      parent.evaluate(() => ({
        gap: Math.round(
          window.innerHeight - (document.querySelector('.tabbar')?.getBoundingClientRect().bottom ?? -1),
        ),
        scrollY: Math.round(window.scrollY),
        docTaller: document.documentElement.scrollHeight - window.innerHeight,
      }));
    for (const tab of ['Field', 'Team', 'Schedule', 'Training', 'Ava']) {
      await nav.getByRole('link', { name: tab, exact: true }).click();
      await expect(nav.locator('.tab.active')).toHaveText(tab);
      // scrolled to the end of the page and back: the bar stays put and the document never moves
      await parent.locator('.app-main').evaluate((el) => el.scrollTo(0, el.scrollHeight));
      expect(await measure(), tab).toEqual({ gap: 0, scrollY: 0, docTaller: 0 });
    }
    await parent.goto('/settings/screen');
    await expect(parent.getByText('The bar is on the bottom edge')).toBeVisible();
    await parent.goto('/home');
    await expect(parent.getByRole('heading', { level: 1, name: 'Ava' })).toBeVisible();
  });

  test("contact card: approval made the parent a contact; roster shows parents' names (D57)", async () => {
    // the coach: Ava's card lists Parent Pat with the invite phone, In app, call/text/email/vCard
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    const avaRow = coach.locator('.group').getByRole('link', { name: /Ava/ });
    await expect(avaRow).toContainText('Parent');
    await avaRow.click();
    await expect(coach.getByRole('heading', { level: 1 })).toContainText('Ava');
    await expect(coach.getByText('Parents', { exact: true })).toBeVisible();
    await expect(coach.getByText('Parent Pat')).toBeVisible();
    await expect(coach.getByText('(555) 010-0001')).toBeVisible();
    await expect(coach.getByText('In app')).toBeVisible();
    await expect(coach.getByRole('link', { name: 'Call Parent Pat' })).toHaveAttribute(
      'href',
      'tel:+15550100001',
    );
    await expect(coach.getByRole('link', { name: 'Text Parent Pat' })).toHaveAttribute(
      'href',
      'sms:+15550100001',
    );
    await expect(coach.getByRole('button', { name: 'Add Parent Pat to contacts' })).toBeVisible();
    await expect(coach.getByRole('switch', { name: 'Share Parent Pat with team parents' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(coach.getByLabel('Shirt size')).toBeVisible();
    // back goes where we came from
    await coach.getByRole('link', { name: 'Team', exact: true }).first().click();
    await expect(coach).toHaveURL(/\/team$/);
    // the team sheet exists for staff
    await coach.goto('/team/sheet');
    await expect(coach.getByRole('heading', { level: 1, name: 'Team sheet' })).toBeVisible();
    await expect(coach.getByRole('cell', { name: /Parent Pat/ })).toBeVisible();
    await expect(coach.getByRole('button', { name: 'CSV' })).toBeVisible();

    // the parent: own card is editable, shares are visible, the team sheet is not
    await parent.goto('/team');
    await parent.getByRole('radio', { name: 'Roster' }).click();
    await expect(parent.getByRole('button', { name: 'Edit roster' })).toHaveCount(0);
    await parent.locator('.group').getByRole('link', { name: /Ben/ }).click();
    await expect(parent.getByRole('heading', { level: 1 })).toContainText('Ben');
    await expect(parent.getByText('Nothing shared with the team yet.')).toBeVisible();
    await expect(parent.getByLabel('Shirt size')).toHaveCount(0);
    await parent.goto('/team/sheet');
    await expect(parent).toHaveURL(/\/team$/);
  });

  test('the coach types a contact for Ben ahead of the parent, with the email she will join with (D116)', async () => {
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    await coach.locator('.group').getByRole('link', { name: /Ben/ }).click();
    await expect(coach.getByRole('heading', { level: 1 })).toContainText('Ben');
    await coach.getByRole('button', { name: 'Add contact' }).click();
    const sheet = coach.getByRole('dialog', { name: 'Add contact' });
    await sheet.getByLabel('Name').fill('Typed Dana');
    await sheet.getByRole('combobox', { name: 'Relationship' }).selectOption('Mother');
    await sheet.getByLabel('Email (optional)').fill(`Dana-${run}@Example.com`);
    await sheet.getByRole('switch', { name: 'Share with team parents' }).click();
    await sheet.getByRole('button', { name: 'Add contact' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Contact added' })).toBeVisible();
    await expect(coach.locator('.person')).toHaveCount(1);
    await expect(coach.getByText('Typed Dana')).toBeVisible();
  });

  test('with approval off (the default) a parent joins straight in; the link waits for a coach to confirm it (D91)', async () => {
    await coach.goto('/settings/members');
    const approve = coach.getByRole('switch', { name: 'Approve new parents before they join' });
    await approve.click();
    await expect(approve).toHaveAttribute('aria-checked', 'false');
    [danaCtx, danaPage] = await fresh(coach.context().browser() as Browser);
    const dana = danaPage;
    await dana.goto(`/join/${joinCode}`);
    await expect(dana.getByText(/on the team right away/)).toBeVisible();
    await dana.getByLabel('Your name').fill('Direct Dana');
    await dana.getByLabel('Email').fill(`dana-${run}@example.com`);
    await dana.getByLabel('Password').fill(PASSWORD);
    await dana.getByRole('switch', { name: 'Ben is my child' }).click();
    await dana.getByRole('button', { name: 'Create account and join' }).click();
    // no pending screen: straight to the child's tab, starred and first
    await expect(dana).toHaveURL(/\/home$/, { timeout: 20_000 });
    await expect(dana.getByRole('heading', { level: 1, name: 'Ben' })).toBeVisible();
    await expect(
      dana.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Ben' }),
    ).toBeVisible();
    await expect(dana.getByText('Your coach will confirm your link to Ben')).toBeVisible();
    // withheld until then: the details (and the card's details section)
    await expect(dana.getByLabel('Shirt size')).toHaveCount(0);
    await expect(dana.getByText('Season', { exact: true })).toBeVisible(); // own-child stats are granted
    // the link is the staff's business now: opening the invite again changes nothing
    await dana.goto(`/join/${joinCode}`);
    await expect(dana.getByText('You’re already on this team')).toBeVisible();
    danaLive = realtimeReady(dana);
    await dana.goto('/home');
  });

  test('Members shows who joined this week; one tap confirms the link and the parent sees the details live (D92)', async () => {
    // the Settings row carries the count of unconfirmed links
    await coach.goto('/settings');
    await expect(coach.getByRole('link', { name: /Members & join code/ })).toContainText(
      '1 child link to confirm',
    );
    await coach.goto('/settings/members');
    await expect(coach.getByText('New this week')).toBeVisible();
    const dana = coach.locator('.newmember').filter({ hasText: 'Direct Dana' });
    await expect(dana).toContainText('joined today');
    await expect(dana).toContainText('Ben · unconfirmed');
    // Parent Pat joined this week too, confirmed by approval
    await expect(coach.locator('.newmember').filter({ hasText: 'Parent Pat' })).toContainText(
      'Ava · confirmed',
    );
    // the parent's page must be listening before the link changes, or it never hears of it
    await Promise.race([danaLive, new Promise((r) => setTimeout(r, 30_000))]);
    await dana.getByRole('button', { name: 'Confirm Ben' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Link to Ben confirmed' })).toBeVisible();
    await expect(dana).toContainText('Ben · confirmed');
    // Realtime on the parent's own link: the line goes, the details come
    await expect(danaPage.getByText('Your coach will confirm your link to Ben')).toHaveCount(0, {
      timeout: 15_000,
    });
    await expect(danaPage.getByRole('link', { name: /Ben’s info/ })).toContainText('birthdate');
    await coach.goto('/settings');
    await expect(coach.getByRole('link', { name: /Members & join code/ })).not.toContainText('to confirm');
  });

  test('confirming attached the account to the typed contact: one row, the coach’s label and sharing kept, no duplicate (D116)', async () => {
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    await coach.locator('.group').getByRole('link', { name: /Ben/ }).click();
    await expect(coach.getByRole('heading', { level: 1 })).toContainText('Ben');
    await expect(coach.locator('.person')).toHaveCount(1);
    const person = coach.locator('.person').first();
    await expect(person).toContainText('Typed Dana');
    await expect(person).toContainText('Mother');
    await expect(person).toContainText('In app');
    await expect(coach.getByText('Direct Dana')).toHaveCount(0);
    await expect(coach.getByRole('switch', { name: 'Share Typed Dana with team parents' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect(coach.getByText(/Possible duplicate/)).toHaveCount(0);
  });

  test('a name-only match is a prompt, never automatic: the coach merges it, and Merge with… lives on the edit screen (D116)', async () => {
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    await coach.locator('.group').getByRole('link', { name: /Ava/ }).click();
    await expect(coach.getByRole('heading', { level: 1 })).toContainText('Ava');
    await coach.getByRole('button', { name: 'Add contact' }).click();
    const sheet = coach.getByRole('dialog', { name: 'Add contact' });
    await sheet.getByLabel('Name').fill('Parent Pat');
    await sheet.getByRole('combobox', { name: 'Relationship' }).selectOption('Father');
    await sheet.getByRole('button', { name: 'Add contact' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Contact added' })).toBeVisible();
    await expect(coach.locator('.person')).toHaveCount(2);
    const prompt = coach.getByRole('button', { name: /Possible duplicate: Parent Pat and Parent Pat/ });
    await expect(prompt).toContainText('the same name. Merge?');
    // the edit screen offers the other contact under Merge with…
    await coach.locator('.person').filter({ hasText: 'Father' }).getByRole('button').first().click();
    const edit = coach.getByRole('dialog', { name: 'Edit contact' });
    await expect(edit.getByRole('combobox', { name: 'Merge with' })).toBeVisible();
    await edit.getByRole('button', { name: 'Cancel' }).click();
    await expect(edit).toBeHidden();
    await prompt.click();
    const confirm = coach.getByRole('dialog', { name: 'Merge Parent Pat into Parent Pat?' });
    await confirm.getByRole('button', { name: 'Merge' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Contacts merged' })).toBeVisible();
    await expect(coach.locator('.person')).toHaveCount(1);
    // the typed row survived with its label; the account, phone and email came over
    const person = coach.locator('.person').first();
    await expect(person).toContainText('Father');
    await expect(person).toContainText('(555) 010-0001');
    await expect(person).toContainText('In app');
    await expect(coach.getByText(/Possible duplicate/)).toHaveCount(0);
  });

  test('a scrolled player page at 375px keeps a solid strip behind the status bar (D63)', async () => {
    await parent.setViewportSize({ width: 375, height: 520 });
    await parent.goto('/team');
    await parent.getByRole('radio', { name: 'Roster' }).click();
    await parent.locator('.group').getByRole('link', { name: /Ava/ }).click();
    await expect(parent.getByRole('heading', { level: 1 })).toContainText('Ava');
    const strip = parent.locator('.statusbar-bg');
    await expect(strip).toHaveCount(1);
    await expect(strip).toHaveCSS('position', 'fixed');
    expect(await strip.evaluate((el) => getComputedStyle(el).top)).toBe('0px');
    await parent.evaluate(() => document.querySelector('.app-main')?.scrollTo(0, 300));
    await expect
      .poll(() => parent.evaluate(() => document.querySelector('.app-main')?.scrollTop ?? 0))
      .toBeGreaterThan(50);
    // still fixed at the top after scrolling, above the content
    expect(await strip.evaluate((el) => Number(getComputedStyle(el).zIndex))).toBeGreaterThan(10);
    await expect(parent.getByRole('button', { name: 'Team', exact: true })).toHaveCount(1);
    await parent.setViewportSize({ width: 412, height: 915 });
  });

  test('two player pages: the card from Roster, the skills page from Team → Season (D60, D135)', async () => {
    // Roster → contact card: Parents and Details, no Skills
    await parent.goto('/team');
    await parent.getByRole('radio', { name: 'Roster' }).click();
    await parent.locator('.group').getByRole('link', { name: /Ava/ }).click();
    await expect(parent).toHaveURL(/\/players\/[0-9a-f-]+$/);
    await expect(parent.getByText('Parents', { exact: true })).toBeVisible();
    await expect(parent.getByText('Details', { exact: true })).toBeVisible();
    await expect(parent.getByText('Skills', { exact: true })).toHaveCount(0);
    // Team → Season → skills page: Skills only
    await parent.goto('/team?view=season');
    await parent.getByRole('radio', { name: 'Season' }).click();
    await parent.locator('.statscroll').getByRole('link', { name: /Ava/ }).click();
    await expect(parent).toHaveURL(/\/players\/[0-9a-f-]+\/skills$/);
    await expect(parent.getByText('Skills', { exact: true })).toBeVisible();
    await expect(parent.getByText('Parents', { exact: true })).toHaveCount(0);
    await expect(parent.getByLabel('Shirt size')).toHaveCount(0);
  });

  test('back from a player page returns to the opener: Skill Tests (with scroll), Roster, home (D61)', async () => {
    // Training → Skill Tests table, scrolled down (the coach's eight-row table in a short viewport so it scrolls)
    await coach.setViewportSize({ width: 375, height: 420 });
    await coach.goto('/training?tab=tests');
    // the table renders once the results arrive; scroll restoration may reset an early scroll, so
    // scroll inside the poll until it sticks
    await expect(coach.locator('.matrix').getByRole('link', { name: 'Ava' })).toBeVisible();
    await expect
      .poll(() =>
        coach.evaluate(() => {
          const main = document.querySelector('.app-main');
          main?.scrollTo(0, 400);
          return main?.scrollTop ?? 0;
        }),
      )
      .toBeGreaterThan(100);
    await coach.locator('.matrix').getByRole('link', { name: 'Ava' }).click();
    await expect(coach).toHaveURL(/\/skills$/);
    await coach.getByRole('button', { name: 'Skill Tests', exact: true }).click();
    await expect(coach).toHaveURL(/\/training\?tab=tests$/);
    await expect(coach.locator('.matrix')).toBeVisible();
    await expect
      .poll(() => coach.evaluate(() => document.querySelector('.app-main')?.scrollTop ?? 0))
      .toBeGreaterThan(100);
    await coach.setViewportSize({ width: 412, height: 915 });
    // Roster → card → back to Team
    await parent.goto('/team');
    await parent.getByRole('radio', { name: 'Roster' }).click();
    await parent.locator('.group').getByRole('link', { name: /Ava/ }).click();
    await parent.getByRole('button', { name: 'Team', exact: true }).click();
    await expect(parent).toHaveURL(/\/team$/);
    // home → Ava's info → back to home; the details are edited there (D153)
    await parent.goto('/home');
    await parent.getByRole('link', { name: /Ava’s info/ }).click();
    await expect(parent).toHaveURL(/\/players\/[0-9a-f-]+$/);
    await expect(parent.getByLabel('Shirt size')).toBeVisible();
    await parent.getByRole('button', { name: 'Ava', exact: true }).click();
    await expect(parent).toHaveURL(/\/home$/);
    await parent.setViewportSize({ width: 412, height: 915 });
  });

  test('recording skills: a session for the team, then a tap on a cell (D62)', async () => {
    await coach.goto('/training?tab=tests');
    await coach.getByRole('button', { name: 'Record results' }).click();
    const session = coach.getByRole('dialog', { name: 'Record results' });
    const first = await session.getByRole('combobox', { name: 'Test' }).inputValue();
    expect(first).toBeTruthy();
    await session.getByRole('spinbutton', { name: 'Ava value' }).fill('12');
    await session.getByRole('spinbutton', { name: 'Ben value' }).fill('9');
    await session.getByRole('button', { name: 'Save 2 results' }).click();
    await expect(session).toBeHidden();
    await expect(coach.getByRole('status').filter({ hasText: '2 results saved' })).toBeVisible();
    const avaRow = coach.locator('.matrix tr', { hasText: 'Ava' });
    await expect(avaRow.locator('td').nth(1)).toContainText('12');
    // tap Cal's empty cell for the same test
    const calRow = coach.locator('.matrix tr', { hasText: 'Cal' });
    await calRow.locator('td').nth(1).getByRole('button').click();
    const single = coach.getByRole('dialog', { name: /Record a result · Cal/ });
    await expect(single.getByRole('combobox', { name: 'Test' })).toBeEnabled();
    await single.getByRole('spinbutton').first().fill('7');
    await single.getByRole('button', { name: 'Save result' }).click();
    await expect(single).toBeHidden();
    await expect(calRow.locator('td').nth(1)).toContainText('7');
    // the parent's skills page shows Ava's new result without a reload of anything else
    await parent.goto('/home');
    await expect(parent.getByText(/Best 12/)).toBeVisible();
    // the Skills section is there now, with only the test that has a result (D148)
    await expect(parent.getByText('Skills · personal bests')).toBeVisible();
    const skillRows = parent.locator('.group', { has: parent.getByText(/Best 12/) }).locator('.row');
    await expect(skillRows).toHaveCount(1);
    await expect(parent.getByText('No results yet')).toHaveCount(0);
    // who the child is lives on their info page: the child page ends with one row to it (D153)
    await expect(parent.getByLabel('Shirt size')).toHaveCount(0);
    await expect(parent.getByRole('group', { name: 'Ava’s allergies' })).toHaveCount(0);
    await expect(parent.getByRole('link', { name: /Ava’s info/ })).toHaveCount(1);
    await expect(parent.locator('.app-main .row').last()).toContainText('Ava’s info');
    // every heading sits the same distance under whatever ends the section before it
    const gaps = await parent
      .locator('.app-main .section')
      .evaluateAll((els) =>
        els
          .filter((el) => el.previousElementSibling)
          .map((el) =>
            Math.round(
              el.getBoundingClientRect().top -
                (el.previousElementSibling as Element).getBoundingClientRect().bottom,
            ),
          ),
      );
    expect(gaps.length).toBeGreaterThan(2);
    expect(new Set(gaps).size, gaps.join(' ')).toBe(1);
    // home → skills history → back to home
    await parent.getByRole('link', { name: 'Full skills history' }).click();
    await expect(parent).toHaveURL(/\/skills$/);
    // read here, record under Training: each leads to the other (D153)
    await parent.getByRole('button', { name: 'Record at home' }).click();
    await expect(parent).toHaveURL(/\/training\?tab=tests$/);
    await expect(parent.getByRole('button', { name: 'Record at home' }).first()).toBeVisible();
    // the coach's result is not repeated here, only counted on the way to the history
    await expect(parent.locator('.srcbests .coach')).toHaveCount(0);
    await expect(
      parent.getByRole('link', { name: /full history/ }).filter({ hasText: '1 from the coach' }),
    ).toHaveCount(1);
    await parent.getByRole('link', { name: /Full skills history/ }).click();
    await expect(parent).toHaveURL(/\/skills$/);
    await parent.getByRole('button', { name: 'Training', exact: true }).click();
    await expect(parent).toHaveURL(/\/training\?tab=tests$/);
    await parent.goto('/home');
  });

  test('practice library: Training → Library, First Touch with Learn and Coach Setup at 375px in both themes; the coach adjusts the setup, the parent reads it, Reset to default (D123)', async () => {
    await coach.setViewportSize({ width: 375, height: 812 });
    // it is no longer a Settings row (D135)
    await coach.goto('/settings');
    await expect(coach.getByRole('link', { name: /Practice library/ })).toHaveCount(0);
    await coach.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Training' }).click();
    await coach.getByRole('radio', { name: 'Library' }).click();
    await expect(coach).toHaveURL(/\/training\?tab=library$/);
    // categories are closed to start, each with its count, and open on tap (D139)
    const heads = coach.locator('.libcathead');
    await expect(heads.locator('.name')).toHaveText(['Fundamentals', 'Drills', 'Games']);
    await expect(heads.first()).toHaveAttribute('aria-expanded', 'false');
    await expect(coach.locator('.libcard')).toHaveCount(0);
    await openCategory(coach, 'Fundamentals');
    const card = coach.getByRole('link', { name: /^First Touch\s*Fundamentals/ });
    await expect(card).toContainText('Fundamentals');
    await expect(card).toContainText('Ages 6–10');
    await card.click();
    await expect(coach.getByRole('heading', { level: 1, name: 'First Touch' })).toBeVisible();
    // a drill's page keeps its /library address and the Training tab stays lit (D136)
    await expect(coach).toHaveURL(/\/library\//);
    await expect(
      coach.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Training' }),
    ).toHaveClass(/active/);
    await expect(coach.getByRole('radio', { name: 'Learn' })).toBeChecked();
    await expect(coach.getByText('First touch into space, move with it!')).toBeVisible();
    await expect(coach.locator('.stepcard')).toHaveCount(4);
    // the dots move the step row; the page itself never scrolls sideways
    await coach.getByRole('button', { name: 'Step 3: Move With It' }).click();
    await expect(coach.getByRole('button', { name: 'Step 3: Move With It' })).toHaveAttribute(
      'aria-current',
      'step',
    );
    // the third card is the one on screen (left edge inside the 375px row; the tap may have scrolled the page down)
    await expect
      .poll(async () => (await coach.getByRole('heading', { name: /Move With It/ }).boundingBox())?.x ?? -1)
      .toBeGreaterThan(0);
    expect((await coach.getByRole('heading', { name: /Move With It/ }).boundingBox())?.x).toBeLessThan(200);
    const fits = (page: Page) =>
      page.locator('.app-main').evaluate((el) => el.scrollWidth <= el.clientWidth && window.scrollX === 0);
    for (const scheme of ['light', 'dark'] as const) {
      await coach.emulateMedia({ colorScheme: scheme });
      await expect(fits(coach), `Learn fits 375px (${scheme})`).resolves.toBe(true);
      await expect(coach.getByRole('navigation', { name: 'Main' })).toBeInViewport();
    }
    await expect(coach.getByText('Only using the strong foot.')).toBeAttached();
    await expect(coach.getByText(/It's the first step in all the other plays/)).toBeAttached();

    await coach.getByRole('radio', { name: 'Coach Setup' }).click();
    await expect(coach.getByTestId('drill-cone')).toHaveCount(4);
    await expect(coach.getByRole('img', { name: /4 cones, 3–5 yd \(9–15 ft\)/ })).toBeVisible();
    await coach.getByRole('button', { name: 'Increase Cones' }).click();
    await expect(coach.getByTestId('drill-cone')).toHaveCount(5);
    await coach.getByRole('button', { name: 'Increase Spacing' }).click();
    await coach.getByRole('button', { name: 'Increase Spacing' }).click();
    await coach.getByRole('button', { name: 'Increase Duration' }).click();
    await expect(coach.getByRole('img', { name: /5 cones, 6 yd \(18 ft\)/ })).toBeVisible();
    for (const scheme of ['light', 'dark'] as const) {
      await coach.emulateMedia({ colorScheme: scheme });
      await expect(fits(coach), `Coach Setup fits 375px (${scheme})`).resolves.toBe(true);
    }
    await coach.emulateMedia({ colorScheme: null });
    await expect(coach.getByText('Repeat using both feet.')).toBeAttached();
    await expect(coach.getByText('One ball per pair')).toBeAttached();
    // saved for the team: a reload keeps it, and the parent reads it with no controls
    await coach.reload();
    await expect(coach.getByTestId('drill-cone')).toHaveCount(5);
    await expect(coach.getByRole('group', { name: 'Duration' })).toContainText('5 min');

    await parent.goto('/training?tab=library');
    await openCategory(parent, 'Fundamentals');
    await parent.getByRole('link', { name: /^First Touch\s*Fundamentals/ }).click();
    await expect(parent.locator('.stepcard')).toHaveCount(4);
    await parent.getByRole('radio', { name: 'Coach Setup' }).click();
    await expect(parent.getByTestId('drill-cone')).toHaveCount(5);
    await expect(parent.locator('.setupnums')).toContainText('6 yd (18 ft)');
    await expect(parent.getByRole('button', { name: /Increase|Decrease|Reset/ })).toHaveCount(0);

    await coach.getByRole('button', { name: 'Reset to default' }).click();
    await expect(coach.getByTestId('drill-cone')).toHaveCount(4);
    await expect(coach.getByRole('group', { name: 'Duration' })).toContainText('Not set');
    await expect(coach.getByRole('button', { name: 'Reset to default' })).toHaveCount(0);
    await parent.reload();
    await expect(parent.getByTestId('drill-cone')).toHaveCount(4);
    await coach.setViewportSize({ width: 412, height: 915 });
  });

  test('the Library list: Drills under their groups with counts, left open on the device; a platform admin unpublishes a drill and publishes it again, and the parent never sees the draft (D139)', async () => {
    const GROUPS = [
      'First Touch and Ball Control',
      'Dribbling and Ball Mastery',
      'Striking (Passing and Shooting)',
    ];
    await parent.goto('/training?tab=library');
    const drills = parent
      .locator('.libcat')
      .filter({ has: parent.locator('.name', { hasText: /^Drills$/ }) });
    await expect(drills.locator('.count')).toHaveText('10');
    await expect(parent.getByText('At home', { exact: true })).toHaveCount(0);
    await openCategory(parent, 'Drills');
    // only the groups that have a drill, in the set order
    await expect(drills.locator('.libgroup')).toHaveText(GROUPS);
    await expect(
      parent.getByRole('group', { name: 'Dribbling and Ball Mastery' }).getByRole('link'),
    ).toHaveCount(7);
    await expect(
      parent.getByRole('group', { name: 'Striking (Passing and Shooting)' }).getByRole('link'),
    ).toHaveCount(2);
    await expect(
      parent.getByRole('group', { name: 'First Touch and Ball Control' }).getByRole('link'),
    ).toHaveText(/Juggling/);
    // into a drill and back: the category is still open; the parent has no publish control
    await parent.getByRole('link', { name: /^Juggling/ }).click();
    await expect(parent.getByRole('heading', { level: 1, name: 'Juggling' })).toBeVisible();
    await expect(parent.locator('.homemeta .pill')).toHaveText('First Touch and Ball Control');
    await expect(parent.getByRole('button', { name: /publish/i })).toHaveCount(0);
    await parent.locator('.back').click();
    await expect(parent.getByRole('link', { name: /^Juggling/ })).toBeVisible();
    await parent.reload();
    await expect(parent.getByRole('link', { name: /^Juggling/ })).toBeVisible();

    // the coach here is a platform admin: Unpublish asks first, and says what parents will see
    await coach.goto('/library/juggling');
    await coach.getByRole('button', { name: 'Unpublish' }).click();
    const sheet = coach.getByRole('dialog', { name: 'Unpublish Juggling?' });
    await expect(sheet).toContainText(
      'Parents will no longer see it, and another drill will show in its place in Daily Drills.',
    );
    await sheet.getByRole('button', { name: 'Unpublish' }).click();
    await expect(coach.getByText(/^Draft: only platform admins can see this item/)).toBeVisible();
    // the admin still finds it in the list, marked Draft
    await coach.goto('/training?tab=library');
    await openCategory(coach, 'Drills');
    await expect(coach.getByRole('link', { name: /^Juggling/ })).toContainText('Draft');

    // the parent: one drill fewer, its group gone, and the page itself is not there
    await parent.reload();
    await expect(drills.locator('.count')).toHaveText('9');
    await expect(drills.locator('.libgroup')).toHaveText(GROUPS.slice(1));
    await expect(parent.getByRole('link', { name: /^Juggling/ })).toHaveCount(0);
    await parent.goto('/library/juggling');
    await expect(parent.getByText('This item is not in your team’s practice library.')).toBeVisible();

    // published again from the item
    await coach.getByRole('link', { name: /^Juggling/ }).click();
    await coach.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(coach.getByRole('button', { name: 'Unpublish' })).toBeVisible();
    await expect(coach.getByText(/^Draft:/)).toHaveCount(0);
    await parent.goto('/training?tab=library');
    await expect(drills.locator('.count')).toHaveText('10');
    await expect(drills.locator('.libgroup')).toHaveText(GROUPS);
  });

  test('Daily Drills: a timed challenge on the card: 3, 2, 1, the countdown, reps counted and corrected after TIME!, Record Score to the results page; the streak goes up by one, the target unlocks Level 2, a better score is a NEW RECORD, a score can be deleted; Cone Dribbling runs on a stopwatch with pause and resume (D138, D140)', async () => {
    // the page's clock can be moved on, so a 60-second countdown takes no time here
    await parent.clock.install();
    await parent.setViewportSize({ width: 375, height: 812 });
    await parent.goto('/training');
    // a child with no Done yet starts with Toe Taps at Level 1, whatever the date
    const card = parent.locator('.drillcard.pinned');
    await expect(card).toContainText('Toe Taps');
    // the tag is the drill's Library group (D139)
    await expect(card.locator('.drilltag')).toHaveText('Dribbling and Ball Mastery');
    await expect(card).toContainText('Level 1');
    await expect(card).toContainText(
      'Tap the top of the ball with one foot, then the other. Count every tap.',
    );
    await expect(card).toContainText('Your job: Tap + for every clean one.');
    await expect(card).toContainText('Level 1 best: no score yet');
    await expect(card).toContainText('Target: 40 or more unlocks Level 2');
    await expect(card.getByRole('timer')).toHaveText('1:00');
    // the challenge replaces the Done button; the other levels stay behind More
    await expect(card.getByRole('button', { name: 'Done', exact: true })).toHaveCount(0);
    await expect(card.getByRole('radio')).toHaveCount(0);
    const streak = parent.locator('.streakcard');
    const count = streak.locator('.count b');
    await expect(count).toHaveText(/^\d+$/);
    const before = Number(await count.textContent());
    await expect(streak).not.toContainText('Done for today.');

    const plus = card.getByRole('button', { name: 'One more' });
    const minus = card.getByRole('button', { name: 'One fewer' });
    const reps = card.locator('.chscore');
    /** Start, wait out the 3, 2, 1, tap + that many times, and run the clock to zero. */
    const run = async (taps: number) => {
      await card.getByRole('button', { name: 'Start' }).click();
      await expect(card.locator('.chcount')).toHaveText('3'); // on the card, not full screen
      await expect(card).toContainText('Toe Taps');
      await parent.clock.fastForward(3000);
      await expect(card.getByRole('timer')).toBeVisible();
      for (let i = 0; i < taps; i++) await plus.click();
      await expect(reps).toHaveText(String(taps));
      // the large buttons and the count fit a 375px phone: nothing scrolls sideways
      await expect(
        parent
          .locator('.app-main')
          .evaluate((el) => el.scrollWidth <= el.clientWidth && window.scrollX === 0),
      ).resolves.toBe(true);
      expect((await plus.boundingBox())?.width).toBeGreaterThanOrEqual(88);
      await expect(card.getByRole('button', { name: 'Record Score' })).toHaveCount(0);
      await parent.clock.fastForward(61_000);
      await expect(card.getByRole('alert')).toHaveText('TIME!');
    };

    await run(38);
    // plus and minus still work after the buzzer: a score corrected and entered late
    await plus.click();
    await plus.click();
    await plus.click();
    await minus.click();
    await expect(reps).toHaveText('40');
    await card.getByRole('button', { name: 'Record Score' }).click();

    // the results page: its own address, so a reload shows the same thing
    await expect(parent).toHaveURL(/\/training\/result\/[0-9a-f-]{36}$/);
    await expect(parent.getByRole('heading', { level: 1, name: 'Toe Taps' })).toBeVisible();
    await expect(parent.getByTestId('result-score')).toHaveText('40');
    await expect(parent.locator('.resultbest')).toHaveText('Personal best: 40');
    await expect(parent.getByText('First score at this level: that is the one to beat.')).toBeVisible();
    await expect(parent.getByText('NEW RECORD', { exact: true })).toHaveCount(0);
    await expect(parent.locator('.resultunlock')).toHaveText(
      'Level 2 unlocked! Toe Taps opens at Level 2 next time.',
    );
    await parent.reload();
    await expect(parent.getByTestId('result-score')).toHaveText('40');
    await expect(parent.locator('.resultunlock')).toBeVisible();

    // back on Training: the first score of the day was the Done, and the drill is on Level 2
    await parent.getByRole('link', { name: 'Back to Training' }).click();
    await expect(parent).toHaveURL(/\/training$/);
    await expect(parent.getByText('Done for today!')).toBeVisible();
    await expect(count).toHaveText(String(before + 1));
    await expect(streak).toContainText('Done for today.');
    await expect(card.getByRole('img', { name: 'Done today' })).toBeVisible();
    await expect(card).toContainText('Level 2');
    await expect(card).toContainText(
      'Tap the top of the ball with one foot, then the other, looking up at me, not down at the ball. Count every tap.',
    );
    await expect(card).toContainText('Target: 70 or more unlocks Level 3');
    await card.getByRole('button', { name: 'More' }).click();
    await expect(card).toContainText(
      'Make it harder: Hold up fingers; your child calls out the number without stopping.',
    );
    await expect(card.getByRole('radio', { name: /^Level 2/ })).toHaveAttribute('aria-checked', 'true');
    await card.getByRole('button', { name: 'Less' }).click();

    // attempts are unlimited: a first score at Level 2, then one that ties it, then one that beats it
    await run(2);
    await card.getByRole('button', { name: 'Record Score' }).click();
    await expect(parent.getByTestId('result-score')).toHaveText('2');
    await expect(parent.locator('.resultunlock')).toHaveCount(0); // below the target
    await parent.getByRole('link', { name: 'Try Again' }).click();
    await expect(card).toContainText('Level 2 best: 2');
    await run(2);
    await card.getByRole('button', { name: 'Record Score' }).click();
    await expect(parent.getByText('That ties the best. One better is a new record.')).toBeVisible();
    await expect(parent.getByText('NEW RECORD', { exact: true })).toHaveCount(0);
    await parent.getByRole('link', { name: 'Try Again' }).click();
    await run(3);
    await card.getByRole('button', { name: 'Record Score' }).click();
    await expect(parent.getByText('NEW RECORD', { exact: true })).toBeVisible();
    await expect(parent.locator('.resultbest')).toHaveText('Personal best: 3 (was 2)');
    // deleting it puts the best back; the streak and the Done stay, earned by the day's other scores
    await parent.getByRole('button', { name: 'Delete this score' }).click();
    await parent
      .getByRole('dialog', { name: 'Delete this score?' })
      .getByRole('button', { name: 'Delete this score' })
      .click();
    await expect(parent).toHaveURL(/\/training$/);
    await expect(card).toContainText('Level 2 best: 2');
    await expect(count).toHaveText(String(before + 1));
    await expect(card.getByRole('img', { name: 'Done today' })).toBeVisible();

    // leaving mid-attempt abandons it: nothing is saved
    await card.getByRole('button', { name: 'Start' }).click();
    await parent.clock.fastForward(3000);
    await plus.click();
    await parent.getByRole('radio', { name: 'Skill Tests' }).click();
    await parent.getByRole('radio', { name: 'Daily Drills' }).click();
    await expect(card.getByRole('button', { name: 'Start' })).toBeVisible();
    await expect(card).toContainText('Level 2 best: 2');

    // Cone Dribbling is a stopwatch on four cones: Start, Pause, Resume, Stop, Record Score
    await parent.getByRole('button', { name: 'Do another' }).click();
    await parent.getByRole('button', { name: /^Cone Dribbling/ }).click();
    const cones = parent.locator('.drillcard').filter({ hasText: 'Cone Dribbling' });
    await expect(cones).toContainText(
      'Weave the ball through 4 cones set about 3 yards apart, down and back, without knocking one over.',
    );
    await expect(cones).toContainText('Your job: Run the stopwatch.');
    await expect(cones).toContainText('Target: 10.0 s or less unlocks Level 2');
    const watch = cones.getByRole('timer', { name: 'Stopwatch' });
    await expect(watch).toHaveText('0.00');
    await cones.getByRole('button', { name: 'Start' }).click();
    await parent.clock.fastForward(5000);
    await cones.getByRole('button', { name: 'Pause' }).click();
    await expect(watch).toHaveText(/^5\.\d\d$/);
    await parent.clock.fastForward(30_000); // paused time does not count
    await expect(watch).toHaveText(/^5\.\d\d$/);
    await cones.getByRole('button', { name: 'Resume' }).click();
    await parent.clock.fastForward(2000);
    await cones.getByRole('button', { name: 'Stop' }).click();
    await expect(watch).toHaveText(/^7\.\d\d$/);
    await cones.getByRole('button', { name: 'More' }).click();
    await expect(
      cones.getByRole('img', { name: /Overhead diagram: 4 cones, About 3 yd \(9 ft\)/ }),
    ).toBeVisible();
    await cones.getByRole('button', { name: 'Record Score' }).click();
    await expect(parent.getByRole('heading', { level: 1, name: 'Cone Dribbling' })).toBeVisible();
    await expect(parent.getByText('Course time')).toBeVisible();
    await expect(parent.getByTestId('result-score')).toHaveText(/^7\.\d\d s$/);
    await expect(parent.locator('.resultunlock')).toContainText('Level 2 unlocked!');
    // Try Again opens that drill again, now on Level 2
    await parent.getByRole('link', { name: 'Try Again' }).click();
    await expect(cones).toContainText('Level 2');
    await expect(cones).toContainText('using only your stronger foot');
    await expect(cones).toContainText('Target: 8.0 s or less unlocks Level 3');
    await parent.setViewportSize({ width: 412, height: 915 });
  });

  test('Team Leaderboard: the roster by drills this week with zeros, the top place in gold, my child highlighted, Weekly and Monthly, sort by streak; the coach sees it with no child; nothing overflows at 375px; the Trophy Cabinet shows Getting Started with View All and a badge\u2019s detail (D144)', async () => {
    await parent.setViewportSize({ width: 375, height: 812 });
    await parent.goto('/training');
    await parent.getByRole('radio', { name: 'Leaderboard' }).click();
    await expect(parent).toHaveURL(/\/training\?tab=leaderboard$/);
    const table = parent.getByRole('table', { name: 'Team leaderboard, this week' });
    await expect(table).toBeVisible();
    // everyone on the roster, the drills Ava did above on top
    const rows = table.getByRole('row');
    await expect(rows).toHaveCount(PLAYERS.length + 1);
    const first = rows.nth(1);
    await expect(first).toContainText('Ava');
    await expect(first).toContainText('Your player');
    await expect(first).toHaveClass(/mine/);
    await expect(first.getByRole('img', { name: 'Gold, place 1' })).toBeVisible();
    await expect(table.locator('.prow.mine')).toHaveCount(1);
    // a teammate with no drills is listed with a zero and no medal
    const ben = rows.filter({ hasText: 'Ben' });
    await expect(ben.getByRole('cell').nth(2)).toHaveText('0');
    await expect(ben.getByRole('img')).toHaveCount(0);
    // last week had no drills: the card says so
    await expect(parent.locator('.champcard')).toContainText('Last week\u2019s Training Champion');
    await expect(parent.locator('.champcard')).toContainText('Nobody did a drill last week');
    // nothing is wider than the phone, and the four sections fit on one line
    expect(
      await parent.evaluate(() => {
        const main = document.querySelector('.app-main') as HTMLElement;
        return main.scrollWidth - main.clientWidth;
      }),
    ).toBeLessThanOrEqual(0);
    const segs = await parent.getByRole('radiogroup', { name: 'Training' }).getByRole('radio').all();
    expect(segs).toHaveLength(4);
    const tops = await Promise.all(segs.map(async (x) => (await x.boundingBox())?.y));
    expect(new Set(tops).size).toBe(1);
    for (const x of segs) {
      expect(await x.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    // sort by streak and back; the month
    await parent.getByRole('button', { name: 'Sort by streak' }).click();
    await expect(rows.nth(1)).toContainText('Ava');
    await parent.getByRole('button', { name: 'Sort by drills' }).click();
    await parent.getByRole('radio', { name: 'Monthly' }).click();
    await expect(parent.getByRole('table', { name: 'Team leaderboard, this month' })).toBeVisible();
    await expect(parent.locator('.champcard')).toContainText('Last month\u2019s Training Champion');
    await expect(
      parent.getByRole('table', { name: 'Team leaderboard, this month' }).getByRole('row').nth(1),
    ).toContainText('Ava');

    // the coach has no child on the team and still has the leaderboard, not Daily Drills
    await coach.goto('/training');
    await expect(coach.getByRole('radio', { name: 'Daily Drills' })).toHaveCount(0);
    await coach.getByRole('radio', { name: 'Leaderboard' }).click();
    const coachRows = coach.getByRole('table', { name: 'Team leaderboard, this week' }).getByRole('row');
    await expect(coachRows).toHaveCount(PLAYERS.length + 1);
    await expect(coachRows.nth(1)).toContainText('Ava');
    await expect(coach.locator('.lbtable .prow.mine')).toHaveCount(0);

    // the Trophy Cabinet on the parent's page, above Season
    await parent.goto('/home');
    const trophies = parent.locator('.section', { hasText: /^Trophies/ });
    await expect(trophies).toBeVisible();
    const order = await parent.locator('.section').allTextContents();
    expect(order.findIndex((t) => t.startsWith('Trophies'))).toBe(order.indexOf('Season') - 1);
    const started = parent.locator('.cabinet').getByRole('button', { name: 'Getting Started' });
    await expect(started).toBeVisible();
    await expect(started.locator('img')).toHaveAttribute('src', /badges\/small\/getting-started\.png$/);
    // the thumbnail loads lazily: wait for it, a single look can land before it has arrived
    await expect
      .poll(() =>
        started.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth),
      )
      .toBe(128);
    await started.click();
    const detail = parent.getByRole('dialog', { name: 'Getting Started' });
    await expect(detail.locator('img')).toHaveAttribute('src', /badges\/getting-started\.png$/);
    await expect(detail).toContainText('First counted drill attempt');
    await detail.getByRole('button', { name: 'Done' }).click();
    await expect(detail).toBeHidden();
    // View All: the fifteen badges, the earned one in colour and the others grey
    await parent.getByRole('link', { name: 'View all of Ava\u2019s trophies' }).click();
    await expect(parent).toHaveURL(/\/players\/[0-9a-f-]{36}\/trophies$/);
    await expect(parent.getByRole('heading', { level: 1, name: 'Trophies' })).toBeVisible();
    await expect(parent.locator('.collection .badgebtn')).toHaveCount(16);
    await expect(parent.locator('.collection .badgebtn:not(.unearned)')).toHaveCount(1);
    await expect(parent.getByRole('button', { name: 'Century Club, not earned yet' })).toBeVisible();
    expect(
      await parent.evaluate(() => {
        const main = document.querySelector('.app-main') as HTMLElement;
        return main.scrollWidth - main.clientWidth;
      }),
    ).toBeLessThanOrEqual(0);
    await parent.setViewportSize({ width: 412, height: 915 });
  });

  test('library games: the Games section opens Coach’s Call full screen in a frame, and the bar leads back (D124)', async () => {
    await coach.goto('/library');
    await openCategory(coach, 'Games');
    const card = coach.getByRole('link', { name: /Coach’s Call/ });
    await expect(card).toContainText('Game');
    await card.click();
    await expect(coach).toHaveURL(/\/library\/play\/coachs-call$/);
    const game = coach.frameLocator('iframe.gameframe');
    await expect(game.getByText('Hear the coach. Make the play.')).toBeVisible({ timeout: 15_000 });
    await expect(game.locator('.tile').first()).toBeVisible();
    await coach.getByRole('link', { name: 'Library', exact: true }).click();
    await expect(coach.getByRole('radio', { name: 'Library' })).toHaveAttribute('aria-checked', 'true');
    await expect(coach.getByRole('navigation', { name: 'Main' })).toBeVisible();
  });

  test('team board: announcement, unread dot, banner, comment (D58)', async () => {
    await coach.goto('/board');
    await expect(coach.getByRole('heading', { level: 1, name: 'Team board' })).toBeVisible();
    await coach.getByLabel('New post').fill('Bring water bottles Saturday — the fountain is broken.');
    await coach.getByRole('switch', { name: 'Announcement' }).click();
    await coach.getByRole('button', { name: 'Post' }).click();
    await expect(coach.getByText('Announcement', { exact: true })).toBeVisible();

    // the parent: dot in the header, banner on the home tab, then the board clears the dot
    await parent.goto('/home');
    await expect(parent.getByRole('link', { name: 'Team board, new posts' })).toBeVisible({
      timeout: 15_000,
    });
    const banner = parent.getByRole('status').filter({ hasText: 'Bring water bottles' });
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Dismiss announcement' }).click();
    await expect(banner).toHaveCount(0);
    await parent.getByRole('link', { name: 'Team board, new posts' }).click();
    await expect(parent.getByRole('heading', { level: 1, name: 'Team board' })).toBeVisible();
    await expect(parent.getByRole('link', { name: 'Team board', exact: true })).toBeVisible();
    await expect(parent.getByRole('switch', { name: 'Announcement' })).toHaveCount(0); // parents cannot announce
    await parent.getByLabel(/^Comment on post by/).fill('Got it, thanks!');
    await parent.getByRole('button', { name: 'Send' }).click();
    await expect(parent.getByText('Got it, thanks!')).toBeVisible();

    // the coach sees the comment arrive without reloading
    await expect(coach.getByText('Got it, thanks!')).toBeVisible({ timeout: 15_000 });
    await parent.goto('/games');
  });

  test('parent sees the schedule but no coach controls', async () => {
    await parent.goto('/games');
    await expect(parent.getByRole('heading', { level: 1, name: 'Schedule' })).toBeVisible();
    await expect(parent.getByText('vs Tigers')).toBeVisible();
    await expect(parent.getByRole('button', { name: 'Add', exact: true })).toHaveCount(0);
  });

  test('a parent cannot open the Positions grid and sees no Positions chips on the card (D117)', async () => {
    await parent.goto('/team/positions');
    await expect(parent).toHaveURL(/\/team$/);
    await parent.goto('/team');
    await parent.getByRole('radio', { name: 'Roster' }).click();
    await parent.locator('.group').getByRole('link', { name: /Ava/ }).click();
    await expect(parent.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(parent.getByRole('group', { name: /positions/ })).toHaveCount(0);
  });

  test('parent game detail: rows wrap at 375px with no overlap (layout regression, D55)', async () => {
    await parent.setViewportSize({ width: 375, height: 760 });
    await parent.goto('/games');
    await parent.getByRole('link', { name: /vs Tigers/ }).click();
    await expect(parent.getByRole('heading', { level: 1, name: 'vs Tigers' })).toBeVisible();
    const rows = parent.locator('.row.detail');
    await expect(rows).toHaveCount(4); // When, Where, Address, Home / away
    const when = rows.filter({ hasText: 'When' });
    await expect(when.locator('.val')).toHaveText(/^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}, \d{4} · 9:30 AM$/);
    for (let i = 0; i < 4; i++) {
      const row = rows.nth(i);
      const lbl = await row.locator('.lbl').boundingBox();
      const val = await row.locator('.val').boundingBox();
      const box = await row.boundingBox();
      expect(lbl && val && box).toBeTruthy();
      if (!lbl || !val || !box) continue;
      // no overlap: the value is to the right of the label, or wrapped fully below it
      const sideBySide = val.x >= lbl.x + lbl.width - 1;
      const below = val.y >= lbl.y + lbl.height - 1;
      expect(sideBySide || below, `row ${i}: label and value overlap`).toBe(true);
      expect(val.x + val.width).toBeLessThanOrEqual(box.x + box.width + 1);
    }
    const overflow = await parent.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await test.info().attach('game-detail-parent-375', {
      body: await parent.screenshot({ fullPage: true }),
      contentType: 'image/png',
    });
    await parent.setViewportSize({ width: 412, height: 915 });
    await parent.goto('/games'); // the live-game checks that follow expect the schedule
  });

  test("RSVP: the parent says Ava can't make it from Home; the coach sees the count, the tagged jersey and the attendance list; the switch overrides it (D107)", async () => {
    await parent.goto('/home');
    // unanswered: the prompt, the amber tag, the two buttons; the schedule shows an amber dot (the game is today)
    await expect(parent.getByText('Is Ava going?')).toBeVisible();
    await expect(parent.getByText('Reply needed')).toBeVisible();
    await parent.goto('/games');
    await expect(parent.locator('.rsvpmark')).toHaveAttribute('aria-label', 'Ava: reply needed');
    await parent.goto('/home');
    const out = parent.getByRole('button', { name: 'Can’t make it' });
    await expect(out).toBeVisible();
    await out.click();
    // answered: one status line with a Change link instead of the buttons
    await expect(parent.getByText('Ava can’t make it')).toBeVisible();
    await expect(parent.getByRole('button', { name: 'Change' })).toBeVisible();
    await expect(out).toHaveCount(0);
    await parent.getByRole('button', { name: 'Change' }).click();
    await expect(parent.getByRole('button', { name: 'Can’t make it' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await parent.goto('/home');
    // the schedule row shows a cross by the date, named for screen readers
    await parent.goto('/games');
    await expect(parent.locator('.rsvpmark')).toHaveAttribute('aria-label', 'Ava: can’t make it');
    // the coach: the row count, the attendance list, the Field
    await coach.goto('/games');
    await expect(coach.locator('.rsvpcount')).toHaveText('7 in · 1 out');
    await coach.getByRole('link', { name: /vs Tigers/ }).click();
    await expect(coach.getByRole('heading', { level: 1, name: 'vs Tigers' })).toBeVisible();
    const outGroup = coach.locator('.attgroup').nth(1);
    await expect(outGroup).toContainText('Ava');
    await expect(outGroup).toContainText('by parent');
    await coach.goto('/field');
    // Ava was auto-filled into the plan: she keeps her spot with the red OUT tag and the note names her
    await expect(coach.locator('.shirt.heldout').first()).toBeVisible();
    await expect(
      coach.getByRole('status').filter({ hasText: 'A parent says Ava can’t make it' }),
    ).toBeVisible();
    await expect(coach.locator('.benchlabel').first()).toContainText('Out: Ava (parent)');
    await expect(coach.locator('.benchq .shirt', { hasText: 'Ava' })).toHaveCount(0);
    // the rotation view lists her out with the parent note; the switch overrides the reply
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Rotation' }).click();
    await expect(coach.getByText('Parent: can’t make it')).toBeVisible();
    await coach.getByRole('switch', { name: /Ava is out/ }).click();
    await expect(coach.getByText('Parent: can’t make it')).toHaveCount(0);
    await coach.goto('/games');
    await expect(coach.locator('.rsvpcount')).toHaveText('8 in · 0 out');
    await coach.getByRole('link', { name: /vs Tigers/ }).click();
    await expect(coach.locator('.attgroup').nth(0)).toContainText('by coach');
    // the parent sees the coach's answer
    await parent.goto('/home');
    await expect(parent.getByText('Ava is going')).toBeVisible();
    await parent.goto('/games');
  });

  test('allergies: the parent answers on the child’s info page, the team sees a summary with no names (D114, D153)', async () => {
    await parent.goto('/home');
    await parent.getByRole('link', { name: /Ava’s info/ }).click();
    const chips = parent.getByRole('group', { name: 'Ava’s allergies' });
    await expect(chips).toBeVisible();
    await expect(parent.getByText('Not answered yet.', { exact: false })).toBeVisible();
    await chips.getByRole('button', { name: 'Peanuts' }).click();
    await expect(chips.getByRole('button', { name: 'Peanuts' })).toHaveAttribute('aria-pressed', 'true');
    await chips.getByRole('button', { name: 'Other' }).click();
    await parent.getByLabel('Other allergen').fill('Kiwi');
    await parent.getByLabel('Notes').fill('EpiPen in the bag');
    // the notes save when the field is left; wait for that request before reloading
    const saved = parent.waitForResponse(
      (r) => r.url().includes('player_allergies') && (r.request().postData() ?? '').includes('EpiPen'),
    );
    await parent.getByLabel('Notes').blur();
    await saved;
    await parent.reload();
    await expect(
      parent.getByRole('group', { name: 'Ava’s allergies' }).getByRole('button', { name: 'Peanuts' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(parent.getByLabel('Other allergen')).toHaveValue('Kiwi');
    await expect(parent.getByLabel('Notes')).toHaveValue('EpiPen in the bag');
    // the coach's roster: the combined list, the Other name, the unanswered note, never the notes
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    const summary = coach.locator('.row').filter({ hasText: 'Allergies on the team' });
    await expect(summary).toContainText('Peanuts, Kiwi · Not every family has answered.');
    await expect(summary).not.toContainText('EpiPen');
    await expect(summary).not.toContainText('Ava');
    // another parent sees the same summary and nothing private
    await danaPage.goto('/team');
    await danaPage.getByRole('radio', { name: 'Roster' }).click();
    await expect(danaPage.locator('.row').filter({ hasText: 'Allergies on the team' })).toContainText(
      'Peanuts, Kiwi',
    );
  });

  test('snack signup: the coach turns it on, the family claims the game, Home and the schedule show it, can’t make it asks to release (D115)', async () => {
    await parent.goto('/home');
    await expect(parent.getByRole('link', { name: /Snacks for/ })).toHaveCount(0);
    await coach.goto('/settings');
    await coach
      .getByRole('radiogroup', { name: 'Snack signup' })
      .getByRole('radio', { name: 'Games' })
      .click();
    await expect(coach.getByRole('status').filter({ hasText: 'Snack signup · Games' })).toBeVisible();
    await coach.reload();
    await expect(
      coach.getByRole('radiogroup', { name: 'Snack signup' }).getByRole('radio', { name: 'Games' }),
    ).toHaveAttribute('aria-checked', 'true');
    // the parent: the link, the list with the allergy summary on top, one tap to claim
    await parent.goto('/home');
    // the card names the game it is for, under its own heading and not the Next up card (D145)
    const snackCard = parent.getByRole('link', { name: /Snacks for \w+’s game/ });
    await expect(snackCard).toContainText('vs Tigers');
    await expect(snackCard).toContainText('nobody has signed up yet');
    await expect(parent.locator('.homecard').getByRole('link', { name: /Snacks for/ })).toHaveCount(0);
    await snackCard.click();
    await expect(parent).toHaveURL(/\/snacks$/);
    await expect(parent.locator('.row').filter({ hasText: 'Allergies on the team' })).toContainText(
      'Peanuts, Kiwi',
    );
    const row = parent.getByRole('button', { name: /vs Tigers.*snacks Open/ });
    await row.click();
    await expect(parent.getByRole('status').filter({ hasText: 'Ava’s family brings snacks' })).toBeVisible();
    await expect(parent.getByRole('button', { name: /vs Tigers.*Ava’s family \(yours\)/ })).toContainText(
      'Ava’s family · you',
    );
    await expect(parent.getByText(/Your family: 1 of 1 this season/)).toBeVisible();
    // Home's Next up card and the game page say so, with the allergies to mind
    await parent.goto('/home');
    await expect(parent.getByText('You’re bringing snacks.')).toBeVisible();
    await expect(parent.getByRole('link', { name: /Snacks for \w+’s game/ })).toContainText(
      'you’re bringing them',
    );
    await expect(parent.locator('.snacknote')).toContainText('Peanuts, Kiwi');
    await parent.goto('/games');
    await expect(parent.getByRole('img', { name: 'Snacks: Ava’s family' })).toHaveClass(/taken/);
    await parent.getByRole('link', { name: /vs Tigers/ }).click();
    await expect(parent.getByText('You’re bringing snacks')).toBeVisible();
    await expect(parent.getByRole('button', { name: 'Release' })).toBeVisible();
    // the coach's schedule: a filled icon, no extra text; the game page names the family
    await coach.goto('/games');
    await expect(coach.getByRole('img', { name: 'Snacks: Ava’s family' })).toHaveClass(/taken/);
    await coach.getByRole('link', { name: /vs Tigers/ }).click();
    await expect(coach.locator('.snackrow')).toContainText('Ava’s family');
    // can't make it: the family is asked to release; keeping it flags the game for the coach
    await parent.goto('/home');
    await parent.getByRole('button', { name: 'Change' }).click();
    await parent.getByRole('button', { name: 'Can’t make it' }).click();
    const ask = parent.getByRole('dialog', { name: 'You’re bringing snacks for this one' });
    await expect(ask).toBeVisible();
    await ask.getByRole('button', { name: 'Keep it' }).click();
    await coach.goto('/games');
    await expect(coach.getByRole('img', { name: 'Snacks: Ava’s family, who can’t make it' })).toHaveClass(
      /flagged/,
    );
    await coach.getByRole('link', { name: /vs Tigers/ }).click();
    await expect(coach.locator('.snackrow')).toContainText('can’t make it: find another family');
    // going again clears the flag; the coach can reassign from the game page
    await parent.goto('/home');
    await parent.getByRole('button', { name: 'Change' }).click();
    await parent.getByRole('button', { name: 'Going' }).click();
    await expect(parent.getByText('Ava is going')).toBeVisible();
    await coach.goto('/games');
    await expect(coach.getByRole('img', { name: 'Snacks: Ava’s family' })).toHaveClass(/taken/);
    await coach.getByRole('link', { name: /vs Tigers/ }).click();
    await coach.locator('.snackrow').click();
    const who = coach.getByRole('dialog', { name: 'Who brings snacks?' });
    await who.getByRole('button', { name: 'Ben’s family' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Ben’s family brings snacks' })).toBeVisible();
    await expect(coach.locator('.snackrow')).toContainText('Ben’s family');
    await parent.goto('/home');
    await expect(parent.getByText('You’re bringing snacks.')).toHaveCount(0);
    await parent.goto('/games');
  });

  test('coach starts the game; the parent sees it go live', async () => {
    await coach.goto('/games');
    await coach.getByRole('link', { name: /vs Tigers/ }).click();
    await expect(coach.getByRole('heading', { level: 1, name: 'vs Tigers' })).toBeVisible();
    await coach.getByRole('button', { name: 'Start game' }).click();
    // any Start game opens the Field for that game (D109)
    await expect(coach).toHaveURL(/\/field$/);
    await expect(coach.getByText(/Live vs Tigers/)).toBeVisible();
    await coach.goto('/games');
    await coach.getByRole('button', { name: /In progress · vs Tigers/ }).click();
    await expect(coach.getByRole('button', { name: 'Finish game' })).toBeVisible();
    await expect(coach.getByLabel('Us 0, them 0')).toBeVisible();
    await expect(parent.getByText('In progress · vs Tigers')).toBeVisible({ timeout: 15_000 });
    await expect(parent.getByLabel('Us 0, them 0')).toBeVisible();
  });

  test("once the game has started the parent's reply is locked; the coach can still change it (D107)", async () => {
    await parent.goto('/home');
    await parent.getByText('In progress · vs Tigers').click();
    await expect(parent.getByRole('heading', { level: 1, name: 'vs Tigers' })).toBeVisible();
    // locked: the status line without Change, no buttons
    await expect(parent.getByText('Ava is going')).toBeVisible();
    await expect(parent.getByRole('button', { name: 'Change' })).toHaveCount(0);
    await expect(parent.getByRole('button', { name: 'Going' })).toHaveCount(0);
    await expect(parent.getByText('Replies closed: the game has started.')).toBeVisible();
    await coach
      .getByRole('radiogroup', { name: 'Ava: attendance' })
      .getByRole('radio', { name: 'Out' })
      .click();
    await expect(coach.locator('.attgroup').nth(1)).toContainText('Ava');
    await coach
      .getByRole('radiogroup', { name: 'Ava: attendance' })
      .getByRole('radio', { name: 'In' })
      .click();
    await expect(coach.locator('.attgroup').nth(0)).toContainText('Ava');
    await parent.goto('/games');
  });

  test('coach adds a goal; the parent sees the score update live', async () => {
    await coach.getByRole('button', { name: 'Add goal' }).click();
    const sheet = coach.getByRole('dialog', { name: 'Goal · vs Tigers' });
    await pickPlayer(sheet, 'Scorer', '#1 Ava');
    await sheet.getByRole('button', { name: 'Add our goal' }).click();
    await expect(sheet).toBeHidden();
    await expect(coach.getByLabel('Us 1, them 0')).toBeVisible();
    await expect(parent.getByLabel('Us 1, them 0')).toBeVisible({ timeout: 15_000 });
  });

  test("stats visibility: a parent sees other children's goals as 'Goal', own child by name (D56)", async () => {
    // a second goal by Ben, who is not the parent's child
    await coach.getByRole('button', { name: 'Add goal' }).click();
    const sheet = coach.getByRole('dialog', { name: 'Goal · vs Tigers' });
    await pickPlayer(sheet, 'Scorer', '#2 Ben');
    await sheet.getByRole('button', { name: 'Add our goal' }).click();
    await expect(sheet).toBeHidden();
    await expect(coach.getByLabel('Us 2, them 0')).toBeVisible();

    await parent.goto('/games');
    await parent.getByRole('button', { name: /In progress · vs Tigers/ }).click();
    await expect(parent.getByRole('heading', { level: 1, name: 'vs Tigers' })).toBeVisible();
    const log = parent.locator('.section', { hasText: 'Goals · 2' }).locator('xpath=following-sibling::*[1]');
    await expect(log).toContainText('Ava');
    await expect(log.locator('.row', { hasText: /Q[0-9]Goal/ })).toHaveCount(1); // Ben's goal, name withheld
    await expect(log).not.toContainText('Ben');

    await parent.goto('/team?view=season');
    await parent.getByRole('radio', { name: 'Season' }).click();
    const rows = parent.locator('.statscroll .prow:not(.stathead)');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Ava');

    // the coach opens stats to the whole team
    await coach.goto('/settings');
    await coach
      .getByRole('radiogroup', { name: 'Parents can see stats for' })
      .getByRole('radio', { name: 'Team' })
      .click();
    await expect(coach.getByRole('status').filter({ hasText: 'whole team' })).toBeVisible();
    await parent.reload();
    await parent.getByRole('radio', { name: 'Season' }).click();
    await expect(parent.locator('.statscroll .prow:not(.stathead)')).toHaveCount(PLAYERS.length);
    await parent.goto(`/games`);
    await parent.getByRole('button', { name: /In progress · vs Tigers/ }).click();
    const log2 = parent
      .locator('.section', { hasText: 'Goals · 2' })
      .locator('xpath=following-sibling::*[1]');
    await expect(log2.locator('.row', { hasText: /Q[0-9]Ben/ })).toHaveCount(1);
    await coach.goto('/games');
    await coach.getByRole('button', { name: /In progress · vs Tigers/ }).click();
  });

  test('coach finishes the game and Team → Season shows the result', async () => {
    await coach.getByRole('button', { name: 'Finish game' }).click();
    const confirm = coach.getByRole('dialog', { name: 'Finish game vs Tigers?' });
    await confirm.getByRole('button', { name: 'Finish game' }).click();
    await expect(confirm).toBeHidden();
    await expect(coach.getByRole('button', { name: 'Finish game' })).toHaveCount(0);

    await coach.goto('/team?view=season');
    await coach.getByRole('radio', { name: 'Season' }).click();
    // "Last game" on top and the Results row both lead to it
    await expect(coach.getByRole('link', { name: /vs Tigers/ })).toHaveCount(2);
    await expect(coach.getByRole('link', { name: /Last game/ })).toContainText('vs Tigers');
    const result = coach.getByRole('link', { name: /vs Tigers/ }).last();
    await expect(result).toBeVisible();
    await expect(result.getByText('Win')).toBeVisible();
    await expect(result.getByLabel('Us 2, them 0')).toBeVisible();
    const avaRow = coach.locator('.prow', { has: coach.getByRole('link', { name: /^Ava/ }) });
    await expect(avaRow.getByLabel('Goals: 1')).toBeVisible();

    // the parent sees the same result, read-only
    await parent.goto('/team?view=season');
    await parent.getByRole('radio', { name: 'Season' }).click();
    await expect(
      parent
        .getByRole('link', { name: /vs Tigers/ })
        .last()
        .getByText('Win'),
    ).toBeVisible();
  });

  test('badges from the game: Ava\u2019s goal is First Goal and Goal, the shutout a Clean Sheet; the coach gives Golden Glove on the game page and takes it back; the coach sees a player\u2019s cabinet (D144)', async () => {
    // the coach's game page: Awards under the goals
    await coach.goto('/team?view=season');
    await coach.getByRole('radio', { name: 'Season' }).click();
    await coach
      .getByRole('link', { name: /vs Tigers/ })
      .last()
      .click();
    // a finished game (D145): Back names the Season it was opened from and the Team tab stays lit
    await expect(coach.locator('.backrow')).toContainText('Season');
    await expect(coach.getByRole('navigation', { name: 'Main' }).locator('.tab.active')).toHaveText('Team');
    // what happened comes first, the arrangements last; an empty note for parents is not shown
    const heads = (await coach.locator('.page .section').allTextContents()).map((t) => t.trim());
    const at = (re: RegExp) => heads.findIndex((h) => re.test(h));
    expect(at(/^Awards/)).toBe(0);
    expect(at(/^Goals/)).toBeGreaterThan(at(/^Awards/));
    expect(at(/^Player stats/)).toBeGreaterThan(at(/^Goals/));
    expect(at(/^(Lineups|Playing time)/)).toBeGreaterThan(at(/^Player stats/));
    expect(at(/^Attendance/)).toBeGreaterThan(at(/^(Lineups|Playing time)/));
    expect(at(/^Details/)).toBeGreaterThan(at(/^Attendance/));
    if (!(await coach.getByText('Wear white', { exact: false }).count())) {
      expect(at(/^Note for parents/)).toBe(-1);
    }
    // the other team's goals are one line that opens; ours stay listed one by one
    await coach.getByRole('button', { name: 'Add goal' }).click();
    const theirs = coach.getByRole('dialog', { name: 'Goal · vs Tigers' });
    await theirs.getByRole('button', { name: 'Add opponent goal' }).click();
    await expect(theirs).toBeHidden();
    const goalLog = coach
      .locator('.section', { hasText: /^Goals · 3$/ })
      .locator('xpath=following-sibling::*[1]');
    const oppLine = goalLog.getByRole('button', { name: 'Opponent goals: 1' });
    await expect(oppLine).toHaveAttribute('aria-expanded', 'false');
    await expect(goalLog.getByRole('button', { name: /Ava/ })).toBeVisible();
    await expect(goalLog.getByRole('button', { name: /^(?!Undo).*Tigers goal/ })).toHaveCount(0);
    await oppLine.click();
    await expect(oppLine).toHaveAttribute('aria-expanded', 'true');
    await goalLog.getByRole('button', { name: /^(?!Undo).*Tigers goal/ }).click();
    await coach
      .getByRole('dialog', { name: 'Edit goal' })
      .getByRole('button', { name: 'Delete this goal' })
      .click();
    await coach
      .getByRole('dialog', { name: 'Delete goal?' })
      .getByRole('button', { name: 'Delete goal' })
      .click();
    await expect(coach.locator('.section', { hasText: /^Goals · 2$/ })).toBeVisible();
    await expect(coach.getByRole('button', { name: /Opponent goals/ })).toHaveCount(0);
    // Back returns to the Season view
    await coach.locator('.backrow .back').click();
    await expect(coach).toHaveURL(/\/team(\?|$)/);
    await expect(coach.getByRole('link', { name: /Last game/ })).toBeVisible();
    await coach
      .getByRole('link', { name: /vs Tigers/ })
      .last()
      .click();
    const glove = coach.getByRole('button', { name: /Golden Glove/ });
    await expect(glove).toContainText('Not given for this game');
    await glove.click();
    const sheet = coach.getByRole('dialog', { name: 'Give Golden Glove' });
    await sheet.getByRole('button', { name: /Ava/ }).click();
    await expect(sheet.getByRole('button', { name: /Ava/ })).toHaveAttribute('aria-pressed', 'true');
    await sheet.getByRole('button', { name: /Ben/ }).click();
    await expect(sheet.getByRole('button', { name: /Ben/ })).toHaveAttribute('aria-pressed', 'true');
    // given by mistake: taken back
    await sheet.getByRole('button', { name: /Ben/ }).click();
    await expect(sheet.getByRole('button', { name: /Ben/ })).toHaveAttribute('aria-pressed', 'false');
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(glove).toContainText('Ava');
    await expect(glove).not.toContainText('Ben');

    // the parent's cabinet: the game's badges and the award, newest first, no more than five
    await parent.goto('/home');
    const cabinet = parent.locator('.cabinet');
    await expect(cabinet.getByRole('button', { name: 'Golden Glove' })).toBeVisible();
    await expect(cabinet.getByRole('button', { name: 'First Goal' })).toBeVisible();
    await expect(cabinet.getByRole('button', { name: 'Goal', exact: true })).toBeVisible();
    await expect(cabinet.getByRole('button', { name: 'Clean Sheet' })).toBeVisible();
    await expect(cabinet.getByRole('button', { name: 'Getting Started' })).toBeVisible();
    await expect(cabinet.locator('.badgebtn')).toHaveCount(5);
    // a parent has no Awards section on the game page
    await parent.goto('/team?view=season');
    await parent.getByRole('radio', { name: 'Season' }).click();
    await parent
      .getByRole('link', { name: /vs Tigers/ })
      .last()
      .click();
    await expect(parent.getByRole('heading', { level: 1 })).toContainText('Tigers');
    await expect(parent.getByRole('button', { name: /Golden Glove/ })).toHaveCount(0);

    // the coach sees the same cabinet on the player's page under Team
    await coach.goto('/team');
    await coach.getByRole('link', { name: /Ava/ }).first().click();
    if (!/\/players\/[0-9a-f-]{36}$/.test(coach.url())) {
      const id = /players\/([0-9a-f-]{36})/.exec(coach.url())?.[1];
      await coach.goto(`/players/${id}`);
    }
    await expect(coach.locator('.section', { hasText: /^Trophies · 5$/ })).toBeVisible();
    await expect(coach.locator('.cabinet').getByRole('button', { name: 'Golden Glove' })).toBeVisible();
  });

  test('Practice MVP and Schedule → Past: a practice from yesterday is under Past only, the coach gives Practice MVP there to two players and takes one back, the picker counts, the parent’s collection shows it; a finished game opens from Past and Back returns to Past (D149)', async () => {
    const day = (offset: number) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const addPractice = async (date: string) => {
      await coach.goto('/games');
      await coach.getByRole('button', { name: 'Add' }).click();
      await coach
        .getByRole('dialog', { name: 'Add to the schedule' })
        .getByRole('button', { name: 'New practice' })
        .click();
      const form = coach.getByRole('dialog', { name: 'New practice' });
      await form.getByLabel('Date', { exact: true }).fill(date);
      await form.getByLabel('Start time').fill('17:00');
      await form.getByRole('button', { name: 'Add practice' }).click();
      await expect(form).toBeHidden();
    };
    await addPractice(day(-1));

    // Upcoming is the default; yesterday's practice is not on it
    const when = coach.getByRole('radiogroup', { name: 'Upcoming or past' });
    await expect(when.getByRole('radio', { name: 'Upcoming' })).toBeChecked();
    await expect(coach.getByRole('link', { name: /^Practice/ })).toHaveCount(0);

    // Past: the finished game with its score and yesterday's practice, newest first
    await when.getByRole('radio', { name: 'Past' }).click();
    await expect(coach).toHaveURL(/\/games\?when=past$/);
    await expect(coach.getByText('Past · this season')).toBeVisible();
    const pastRows = coach
      .locator('.section', { hasText: 'Past · this season' })
      .locator('xpath=following-sibling::*[1]');
    await expect(pastRows.getByRole('link')).toHaveCount(2);
    await expect(pastRows.getByRole('link').first()).toContainText('vs Tigers');
    await expect(pastRows.getByRole('link').last()).toContainText('Practice');
    await coach
      .getByRole('radiogroup', { name: 'Schedule view' })
      .getByRole('radio', { name: 'Practices' })
      .click();
    await expect(pastRows.getByRole('link')).toHaveCount(1);
    await coach
      .getByRole('radiogroup', { name: 'Schedule view' })
      .getByRole('radio', { name: 'All' })
      .click();

    // a finished game opens from Past; Back returns to Schedule with Past still chosen
    await pastRows.getByRole('link', { name: /vs Tigers/ }).click();
    await expect(coach).toHaveURL(/\/games\/[0-9a-f-]{36}$/);
    await expect(coach.locator('.backrow')).toContainText('Schedule');
    await expect(coach.getByRole('navigation', { name: 'Main' }).locator('.tab.active')).toHaveText(
      'Schedule',
    );
    await coach.locator('.backrow .back').click();
    await expect(coach).toHaveURL(/\/games\?when=past$/);
    await expect(when.getByRole('radio', { name: 'Past' })).toBeChecked();

    // the past practice: Awards first, as on a finished game
    await pastRows.getByRole('link', { name: /^Practice/ }).click();
    await expect(coach).toHaveURL(/\/practices\/[0-9a-f-]{36}$/);
    const mvp = coach.getByRole('button', { name: /Practice MVP/ });
    await expect(mvp).toContainText('Not given for this practice');
    const heads = (await coach.locator('.page .section').allTextContents()).map((t) => t.trim());
    expect(heads[0]).toBe('Awards');
    await expect(coach.getByRole('button', { name: /Golden Glove/ })).toHaveCount(0);
    await mvp.click();
    const sheet = coach.getByRole('dialog', { name: 'Give Practice MVP' });
    await expect(sheet.getByRole('button', { name: 'Ava, 0 so far' })).toBeVisible();
    await sheet.getByRole('button', { name: /^Ava/ }).click();
    await expect(sheet.getByRole('button', { name: 'Ava, 1 so far' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // more than one player at the same practice
    await sheet.getByRole('button', { name: /^Ben/ }).click();
    await expect(sheet.getByRole('button', { name: 'Ben, 1 so far' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // given by mistake: taken back
    await sheet.getByRole('button', { name: /^Ben/ }).click();
    await expect(sheet.getByRole('button', { name: 'Ben, 0 so far' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(mvp).toContainText('Ava');
    await expect(mvp).not.toContainText('Ben');
    // a player marked Out for this practice is not offered
    await coach
      .getByRole('radiogroup', { name: 'Cal: attendance' })
      .getByRole('radio', { name: 'Out' })
      .click();
    await expect(coach.getByText(/Attendance · \d+ in · 1 out/)).toBeVisible();
    await mvp.click();
    await expect(sheet.getByRole('button', { name: /^Ava/ })).toBeVisible();
    await expect(sheet.getByRole('button', { name: /^Cal/ })).toHaveCount(0);
    await sheet.getByRole('button', { name: 'Done' }).click();
    // Back from the practice returns to Past too
    await coach.locator('.backrow .back').click();
    await expect(coach).toHaveURL(/\/games\?when=past$/);

    // the parent: Practice MVP in the collection under Practice, earned; no Awards on the practice page
    await parent.goto('/home');
    await parent
      .locator('.cabinet')
      .getByRole('link', { name: /View All/i })
      .or(parent.locator('.cabinet').getByRole('button', { name: /View All/i }))
      .first()
      .click();
    await expect(parent.getByRole('heading', { level: 1, name: 'Trophies' })).toBeVisible();
    await expect(parent.locator('.section', { hasText: /^Practice$/ })).toBeVisible();
    const badge = parent.getByRole('button', { name: 'Practice MVP', exact: true });
    await expect(badge).toBeVisible();
    await expect(badge).not.toHaveClass(/unearned/);
    await badge.click();
    await expect(parent.getByRole('dialog', { name: 'Practice MVP' })).toContainText(
      'For effort, focus and a great attitude at practice.',
    );
    await parent.getByRole('dialog', { name: 'Practice MVP' }).getByRole('button', { name: 'Done' }).click();
    await parent.goto('/games?when=past');
    await parent.getByRole('link', { name: /^Practice/ }).click();
    await expect(parent.getByRole('heading', { level: 1 })).toContainText('Practice');
    await expect(parent.getByRole('button', { name: /Practice MVP/ })).toHaveCount(0);
  });

  /* ---------- clock-based playing time (D65–D76) ---------- */

  test('period mode keeps four quarter cards, each with its own bench row and swap taps (D77)', async () => {
    await coach.goto('/field');
    await expect(coach.locator('.qcard')).toHaveCount(4);
    await expect(coach.locator('.qcard h2').first()).toHaveText('Q1');
    await expect(coach.locator('.benchrow')).toHaveCount(4);
    const card = coach.locator('.qcard').first();
    const first = card.locator('.slot .shirt').first();
    const name = (await first.locator('.name').textContent())?.trim() ?? '';
    const q2First = coach.locator('.qcard').nth(1).locator('.slot .shirt').first().locator('.name');
    const q2Name = (await q2First.textContent())?.trim() ?? '';
    await first.click();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    const benchShirt = card.locator('.bslot .shirt').first();
    const benchName = (await benchShirt.locator('.name').textContent())?.trim() ?? '';
    await benchShirt.click();
    await expect(card.locator('.slot .shirt').first().locator('.name')).toHaveText(benchName, {
      ignoreCase: true,
    });
    await expect(card.locator('.bslot .shirt').first().locator('.name')).toHaveText(name, {
      ignoreCase: true,
    });
    // the other quarters are untouched (Q2's first spot keeps whoever Auto-fill put there)
    await expect(q2First).toHaveText(q2Name, { ignoreCase: true });
  });

  test('coach switches the team to the clock in Team setup (D65)', async () => {
    await coach.goto('/settings/team');
    const saved = teamSaved(coach);
    await coach
      .getByRole('radiogroup', { name: 'Track playing time by' })
      .getByRole('radio', { name: 'Clock' })
      .click();
    await expect(coach.getByRole('status').filter({ hasText: 'Playing time by the clock' })).toBeVisible();
    await expect(coach.getByRole('group', { name: 'Halves' })).toContainText('2');
    await saved;
    const saved2 = teamSaved(coach);
    const len = coach.getByLabel('Half length in minutes');
    await len.fill('20');
    await len.blur();
    await expect(coach.getByRole('status').filter({ hasText: '20-minute half' })).toBeVisible();
    await saved2;
  });

  test('clock-mode Field at 375px: one field of starters, a bench row of small jerseys (D70)', async () => {
    await coach.setViewportSize({ width: 375, height: 760 });
    await coach.goto('/field');
    await expect(coach.locator('.qcard')).toHaveCount(1);
    await expect(coach.getByRole('heading', { level: 2, name: 'Starters' })).toBeVisible();
    const benchRow = coach.getByRole('group', { name: 'Bench' });
    await expect(benchRow).toContainText('Bench · 1');
    const fieldShirt = await coach.locator('.slot .shirt').first().boundingBox();
    const benchShirt = await coach.locator('.bslot .shirt').first().boundingBox();
    // smaller than a field jersey, but big enough for five to a row at 375px (D85)
    expect(fieldShirt && benchShirt && benchShirt.width < fieldShirt.width).toBe(true);
    expect(benchShirt && benchShirt.height >= 44 && benchShirt.width >= 56 && benchShirt.width <= 76).toBe(
      true,
    );
    // no horizontal scroll
    const overflow = await coach.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('select-then-target on the template: field then bench swaps the two, with a hint line', async () => {
    const first = coach.locator('.slot .shirt').first();
    const name = (await first.locator('.name').textContent())?.trim() ?? '';
    expect(name).not.toBe('');
    await first.click();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await expect(coach.getByText(`Tap a bench player for ${name}`, { exact: false })).toBeVisible();
    const benchShirt = coach.locator('.bslot .shirt').first();
    const benchName = (await benchShirt.locator('.name').textContent())?.trim() ?? '';
    await benchShirt.click();
    await expect(coach.locator('.slot .shirt').first().locator('.name')).toHaveText(benchName, {
      ignoreCase: true,
    });
    await expect(coach.locator('.bslot .shirt').first().locator('.name')).toHaveText(name, {
      ignoreCase: true,
    });
    benchPlayer = name;
    await coach.setViewportSize({ width: 412, height: 915 });
  });

  test('coach starts a clock game; both devices read the same clock and the parent is read-only', async () => {
    await coach.goto('/games');
    await coach.getByRole('button', { name: 'Add' }).click();
    await coach
      .getByRole('dialog', { name: 'Add to the schedule' })
      .getByRole('button', { name: 'New game' })
      .click();
    const sheet = coach.getByRole('dialog', { name: 'New game' });
    await sheet.getByLabel('Opponent').fill('Lions');
    await sheet.getByRole('button', { name: 'Start game now' }).click();
    await expect(sheet).toBeHidden();
    // Start game is kickoff: the Field opens with the clock already running (D109)
    await expect(coach).toHaveURL(/\/field$/);
    await expect(coach.getByRole('heading', { level: 2, name: 'H1' })).toBeVisible();
    await expect(coach.locator('.gclock.run')).toBeVisible();
    await expect(coach.getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect(coach.getByRole('button', { name: 'Start clock' })).toHaveCount(0);
    // the parent's phone: same period, running clock, no controls
    await parent.goto('/field');
    await expect(parent.getByRole('heading', { level: 2, name: 'H1' })).toBeVisible();
    await expect(parent.locator('.gclock.run')).toBeVisible({ timeout: 15_000 });
    await expect(parent.getByRole('button', { name: /Start clock|Pause|End H1|Undo/ })).toHaveCount(0);
    await expect(parent.locator('.slot .shirt').first()).toBeDisabled();
    await expect(parent.getByRole('group', { name: 'Bench' })).toContainText('Bench · 1');
  });

  test('an early start: Reset clock while paused in the first period puts the clock and the minutes back to 0:00 (D109)', async () => {
    // a few seconds on the clock first: at 0:00 there is nothing to reset
    await expect(coach.getByLabel(RUN_A_WHILE)).toBeVisible({ timeout: 20_000 });
    await coach.getByRole('button', { name: 'Pause' }).click();
    await expect(coach.getByLabel(/left, paused/)).toBeVisible();
    await coach.getByRole('button', { name: 'Reset clock' }).click();
    const confirm = coach.getByRole('dialog', { name: 'Reset the clock to 0:00?' });
    await confirm.getByRole('button', { name: 'Reset clock' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Clock reset to 0:00' })).toBeVisible();
    await expect(coach.getByLabel('20:00 left, paused')).toBeVisible();
    await expect(coach.getByRole('button', { name: 'Start clock' })).toBeVisible();
    await expect(coach.getByRole('button', { name: 'Reset clock' })).toHaveCount(0);
    await expect(coach.locator('.slot .shirt .jtime').first()).toHaveText('0:00');
    await coach.getByRole('button', { name: 'Start clock' }).click();
    await expect(coach.locator('.gclock.run')).toBeVisible();
    await expect(parent.locator('.gclock.run')).toBeVisible({ timeout: 15_000 });
  });

  test('the game bar at 375px: formation chip, clock and score never overlap, light and dark (D108)', async () => {
    await coach.setViewportSize({ width: 375, height: 812 });
    for (const scheme of ['light', 'dark'] as const) {
      await coach.emulateMedia({ colorScheme: scheme });
      await coach.goto('/field');
      await expect(coach.locator('.gclock')).toBeVisible();
      await expect(noHeaderOverlap(coach), `header overlap (${scheme})`).resolves.toEqual([]);
    }
    await coach.emulateMedia({ colorScheme: null });
    await coach.setViewportSize({ width: 412, height: 915 });
    await coach.goto('/field');
  });

  test('a substitution on the running clock shows on both devices; undo reverses it', async () => {
    const benchShirt = coach.locator('.bslot .shirt').first();
    const benchName = (await benchShirt.locator('.name').textContent())?.trim() ?? '';
    const target = coach.locator('.slot .shirt').first();
    const offName = (await target.locator('.name').textContent())?.trim() ?? '';
    await benchShirt.click();
    await target.click();
    const toastEl = coach.getByRole('status').filter({ hasText: `on for ${offName}` });
    await expect(toastEl).toBeVisible();
    await expect(toastEl).toHaveCSS('opacity', '1'); // settled, not mid-animation
    // the toast sits above the sticky toolbar, never over a control (D80)
    const toastBox = await toastEl.boundingBox();
    const barBox = await coach.locator('.actionbar').boundingBox();
    expect(toastBox && barBox && toastBox.y + toastBox.height <= barBox.y + 1).toBe(true);
    await expect(coach.locator('.slot .shirt').first().locator('.name')).toHaveText(benchName, {
      ignoreCase: true,
    });
    await expect(parent.locator('.slot .shirt').first().locator('.name')).toHaveText(benchName, {
      ignoreCase: true,
      timeout: 15_000,
    });
    await expect(parent.locator('.bslot .shirt').last().locator('.name')).toHaveText(offName, {
      ignoreCase: true,
    }); // joined the right end of the queue (D79)
    // the toolbar's Undo (the toast carries its own, D113)
    await coach.locator('.actionbar').getByRole('button', { name: 'Undo' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Substitution undone' })).toBeVisible();
    await expect(coach.locator('.slot .shirt').first().locator('.name')).toHaveText(offName, {
      ignoreCase: true,
    });
    await expect(parent.locator('.slot .shirt').first().locator('.name')).toHaveText(offName, {
      ignoreCase: true,
      timeout: 15_000,
    });
  });

  test('two on the field in line sub off one after another; the toast offers Undo; a sub while paused shows the nudge (D113)', async () => {
    const first = coach.locator('.slot .shirt').nth(0);
    const second = coach.locator('.slot .shirt').nth(1);
    const firstName = (await first.locator('.name').textContent())?.trim() ?? '';
    const secondName = (await second.locator('.name').textContent())?.trim() ?? '';
    const benchShirt = coach.locator('.bslot .shirt').first();
    const benchName = (await benchShirt.locator('.name').textContent())?.trim() ?? '';
    await first.click();
    await second.click();
    await expect(first.locator('.qbadge')).toHaveText('1');
    await expect(second.locator('.qbadge')).toHaveText('2');
    await expect(coach.getByText(`Tap bench players for ${firstName}, then ${secondName}`)).toBeVisible();
    await expect(coach.getByRole('button', { name: 'Swap positions' })).toBeVisible();
    // the one bench player comes on for the first in line; the second moves up to 1
    await benchShirt.click();
    await expect(coach.locator('.slot .shirt').nth(0).locator('.name')).toHaveText(benchName, {
      ignoreCase: true,
    });
    await expect(coach.locator('.slot .shirt').nth(1).locator('.qbadge')).toHaveText('1');
    await expect(coach.getByText(`Tap a bench player for ${secondName}`)).toBeVisible();
    const toastEl = coach.locator('.toast').filter({ hasText: `${benchName} on for ${firstName}` });
    await expect(toastEl).toBeVisible();
    await toastEl.getByRole('button', { name: 'Undo' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Substitution undone' })).toBeVisible();
    await expect(coach.locator('.slot .shirt').nth(0).locator('.name')).toHaveText(firstName, {
      ignoreCase: true,
    });
    await expect(parent.locator('.slot .shirt').nth(0).locator('.name')).toHaveText(firstName, {
      ignoreCase: true,
      timeout: 15_000,
    });
    // tapping the queued jersey again takes it out of the line
    await coach.locator('.slot .shirt').nth(1).click();
    await expect(coach.locator('.qbadge')).toHaveCount(0);
    // paused: a sub shows the nudge, Resume is one tap, the banner goes once the clock runs
    await coach.getByRole('button', { name: 'Pause' }).click();
    await expect(coach.getByLabel(/left, paused/)).toBeVisible();
    await expect(coach.getByText('Clock is paused')).toHaveCount(0);
    await coach.locator('.bslot .shirt').first().click();
    await coach.locator('.slot .shirt').nth(0).click();
    const nudge = coach.locator('.nudge');
    await expect(nudge).toContainText('Clock is paused');
    await expect(coach.locator('.slot .shirt').nth(0).locator('.name')).toHaveText(benchName, {
      ignoreCase: true,
    });
    await nudge.getByRole('button', { name: 'Resume' }).click();
    await expect(coach.locator('.gclock.run')).toBeVisible();
    await expect(nudge).toHaveCount(0);
    await expect(parent.locator('.gclock.run')).toBeVisible({ timeout: 15_000 });
    // put the kickoff lineup back for the flows that follow
    await coach.locator('.actionbar').getByRole('button', { name: 'Undo' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Substitution undone' })).toBeVisible();
    await expect(coach.locator('.slot .shirt').nth(0).locator('.name')).toHaveText(firstName, {
      ignoreCase: true,
    });
    await expect(parent.locator('.slot .shirt').nth(0).locator('.name')).toHaveText(firstName, {
      ignoreCase: true,
      timeout: 15_000,
    });
  });

  test('a formation change while the clock is paused keeps the same players, the keeper in goal and the minutes (D108)', async () => {
    await expect(coach.getByLabel(RUN_A_WHILE)).toBeVisible({ timeout: 20_000 });
    await coach.getByRole('button', { name: 'Pause' }).click();
    await expect(coach.getByLabel(/left, paused/)).toBeVisible();
    const select = coach.getByRole('combobox', { name: 'Formation' });
    await expect(select).toBeVisible();
    const current = await select.inputValue();
    kickoffFormation = current;
    const options = await select.locator('option').allTextContents();
    const target = options.find((o) => o !== current) ?? '';
    const namesBefore = (await coach.locator('.slot .shirt .name').allTextContents()).map((n) => n.trim());
    const gkBefore = (
      await coach
        .locator('.slot .shirt')
        .filter({ has: coach.locator('.code', { hasText: /^GK$/ }) })
        .locator('.name')
        .textContent()
    )?.trim();
    await select.selectOption(target);
    await expect(coach.getByRole('status').filter({ hasText: `Formation ${target}` })).toBeVisible();
    await expect(select).toHaveValue(target);
    const namesAfter = (await coach.locator('.slot .shirt .name').allTextContents()).map((n) => n.trim());
    expect([...namesAfter].sort()).toEqual([...namesBefore].sort());
    await expect(
      coach
        .locator('.slot .shirt')
        .filter({ has: coach.locator('.code', { hasText: /^GK$/ }) })
        .locator('.name'),
    ).toHaveText(gkBefore ?? '', { ignoreCase: true });
    // the parent's field follows; the game page logs the change; the Rotation view counts no extra shift
    await expect(parent.locator('.pill', { hasText: target })).toBeVisible({ timeout: 15_000 });
    await coach.goto('/games');
    await coach.getByRole('button', { name: /In progress · vs Lions/ }).click();
    await expect(coach.getByText(`Formation ${current} → ${target}`)).toBeVisible();
    await expect(coach.getByText(/1 shift · on the field at/).first()).toBeVisible();
    await coach.goto('/field');
    await coach.getByRole('button', { name: 'Resume' }).click();
    await expect(coach.locator('.gclock.run')).toBeVisible();
  });

  test('pause, end the half: the second half starts at zero with the same players', async () => {
    // let the clock run a few seconds so the first half has a length to correct against later
    await expect(coach.getByLabel(RUN_A_WHILE)).toBeVisible({ timeout: 20_000 });
    await coach.getByRole('button', { name: 'Pause' }).click();
    await expect(coach.getByLabel(/left, paused/)).toBeVisible();
    await coach.getByRole('button', { name: 'End H1' }).click();
    const confirm = coach.getByRole('dialog', { name: /End H1 at/ });
    await confirm.getByRole('button', { name: 'End H1' }).click();
    await expect(coach.getByRole('heading', { level: 2, name: 'H2' })).toBeVisible();
    await expect(coach.getByLabel('20:00 left, paused')).toBeVisible();
    await expect(coach.locator('.slot .shirt.open')).toHaveCount(0);
    await expect(coach.getByRole('button', { name: 'Suggest starters' })).toBeVisible();
    await expect(parent.getByRole('heading', { level: 2, name: 'H2' })).toBeVisible({ timeout: 15_000 });
  });

  test('a goal in clock mode is stamped with the half and the minute (D74)', async () => {
    await coach.setViewportSize({ width: 375, height: 760 }); // one-handed (D96)
    await coach.getByRole('button', { name: 'Start clock' }).click();
    await coach.getByRole('button', { name: /Add a goal/ }).click();
    const sheet = coach.getByRole('dialog', { name: 'Goal · vs Lions' });
    await expect(sheet.getByRole('radiogroup', { name: 'Half' })).toHaveCount(0); // the period comes from the clock
    // the stamp ticks inside the sheet; the sheet itself never re-renders with the clock (D95, D96)
    await expect(sheet.getByText(/^H2 · \d+:\d\d$/)).toBeVisible();
    await pickPlayer(sheet, 'Scorer', '#1 Ava');
    const focused = () => coach.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
    expect(await focused()).toBe('#1 Ava');
    await coach.waitForTimeout(3000);
    await expect(sheet).toBeVisible();
    expect(await focused()).toBe('#1 Ava'); // focus never moved on its own
    await pickPlayer(sheet, 'Assist', '#2 Ben');
    await expect(
      sheet.getByRole('radiogroup', { name: 'Assist' }).getByRole('radio', { name: '#1 Ava' }),
    ).toBeDisabled();
    await sheet.getByRole('button', { name: 'Add our goal' }).click();
    await expect(sheet).toBeHidden();
    await coach.goto('/games');
    await coach.getByRole('button', { name: /In progress · vs Lions/ }).click();
    const log = coach.locator('.section', { hasText: 'Goals · 1' }).locator('xpath=following-sibling::*[1]');
    await expect(log.locator('.qtag')).toHaveText(/^H2 1'$/);
    await expect(coach.getByText('Playing time · live')).toBeVisible();
  });

  test('Rotation in clock mode: minutes bars and the on-field dot, parents read-only (D72)', async () => {
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Rotation' }).click();
    await expect(coach.locator('.minrow.onfield')).toHaveCount(7);
    await expect(coach.locator('.minbar').first()).toBeVisible();
    await expect(coach.getByText(/Playing time · vs Lions/)).toBeVisible();
    await parent.goto('/team');
    await parent.getByRole('radio', { name: 'Rotation' }).click();
    await expect(parent.locator('.minrow')).toHaveCount(PLAYERS.length);
    await expect(parent.getByRole('switch')).toHaveCount(0);
    await expect(parent.locator('.minrow').first()).toContainText('Ava'); // own child first
  });

  test('finishing keeps the starters as the template; Stats show minutes (D73, D76)', async () => {
    await coach.goto('/field');
    await expect(coach.locator('.slot .shirt .name')).toHaveCount(7);
    const starters = await coach.locator('.slot .shirt .name').allTextContents();
    await coach.goto('/games');
    await coach.getByRole('button', { name: /In progress · vs Lions/ }).click();
    await coach.getByRole('button', { name: 'Finish game' }).click();
    const confirm = coach.getByRole('dialog', { name: 'Finish game vs Lions?' });
    await expect(confirm).toContainText('starting lineup stays your plan');
    await confirm.getByRole('button', { name: 'Finish game' }).click();
    await expect(confirm).toBeHidden();
    await coach.goto('/field');
    await expect(coach.getByRole('heading', { level: 2, name: 'Starters' })).toBeVisible();
    await expect(coach.locator('.slot .shirt .name')).toHaveCount(7);
    // the same players as the kickoff, in the kickoff shape, not the formation changed mid-game (D108)
    expect((await coach.locator('.slot .shirt .name').allTextContents()).sort()).toEqual(
      [...starters].sort(),
    );
    await expect(coach.getByRole('combobox', { name: 'Formation' })).toHaveValue(kickoffFormation);
    // Rotation starts over (D147): 0 min for everyone, and a line leads to the finished game
    await coach.goto('/team?view=rotation');
    await expect(coach.getByText('Playing time', { exact: true })).toBeVisible();
    await expect(coach.getByText(/last game vs/)).toHaveCount(0);
    await expect(coach.locator('.minrow.onfield')).toHaveCount(0);
    const zeroRows = coach.locator('.minrow .mintext', { hasText: /^0 min · 0 shifts$/ });
    await expect(zeroRows).toHaveCount(await coach.locator('.minrow .mintext').count());
    await coach.getByRole('link', { name: /No game in progress.*Last game: vs Lions/ }).click();
    await expect(coach).toHaveURL(/\/games\/[0-9a-f-]+$/);
    await expect(coach.getByText('Playing time', { exact: true })).toBeVisible();
    await expect(coach.locator('.tabbar .tab.active')).toHaveText('Team');
    await coach.locator('.backrow .back').click();
    await expect(coach).toHaveURL(/\/team/);
    await coach.goto('/team?view=season');
    await coach.getByRole('radio', { name: 'Season' }).click();
    await expect(coach.locator('.stathead .stat', { hasText: 'MIN' })).toBeVisible();
    await expect(coach.locator('.stathead .stat', { hasText: 'QP' })).toHaveCount(0);
    const avaRow = coach.locator('.prow', { has: coach.getByRole('link', { name: /^Ava/ }) });
    await expect(avaRow.getByLabel(/Minutes played: \d+/)).toBeVisible();
  });

  test('corrections after the game: add a stint for the bench player, with the checks (D75)', async () => {
    await coach.goto('/team?view=season');
    await coach.getByRole('radio', { name: 'Season' }).click();
    await coach.getByRole('link', { name: /Last game/ }).click();
    await expect(coach.getByText('Playing time', { exact: true })).toBeVisible();
    const row = coach.locator('.group').getByRole('button', { name: new RegExp(`^${benchPlayer}`) });
    await expect(row).toContainText('0 min');
    await row.click();
    const sheet = coach.getByRole('dialog', { name: `${benchPlayer} · playing time` });
    await sheet.getByRole('button', { name: 'Add a stint' }).click();
    const to = sheet.getByLabel('To (m:ss)');
    await to.fill('99:00');
    await sheet.getByRole('button', { name: 'Save stint' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'inside the period' })).toBeVisible();
    await to.fill('0:01');
    await sheet.getByRole('button', { name: 'Save stint' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Stint added' })).toBeVisible();
    await expect(sheet.getByRole('group', { name: /H1 · [A-Z]+ 0:00 to 0:01/ })).toBeVisible();
    await coach.keyboard.press('Escape');
    await expect(row).toContainText('1 shift');
  });

  test('removing a player removes a parent whose only child it was; the confirmation names them (D93)', async () => {
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    await coach.getByRole('button', { name: 'Edit roster' }).click();
    await coach.getByRole('button', { name: 'Remove Ben' }).click();
    const confirm = coach.getByRole('dialog', { name: 'Ben' });
    await expect(confirm).toContainText('Direct Dana loses access to the team');
    await confirm.getByRole('button', { name: 'Remove player' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Player removed' })).toBeVisible();
    // Dana is out in the same transaction; Parent Pat (Ava) stays
    await danaPage.reload();
    await expect(danaPage).toHaveURL(/\/welcome$/, { timeout: 20_000 });
    await parent.goto('/home');
    await expect(parent.getByRole('heading', { level: 1, name: 'Ava' })).toBeVisible({ timeout: 20_000 });
  });

  test('a new season: roster review, parents of leavers lose access, clean template, past season read-only, admin switches back (D94)', async () => {
    await coach.goto('/settings');
    await coach.getByRole('link', { name: /Start new season/ }).click();
    await expect(coach.getByRole('heading', { level: 1, name: 'Start new season' })).toBeVisible();
    await coach.getByLabel('Name').fill('Spring next');
    await coach.getByRole('button', { name: /Next/ }).click();
    // Ava is not returning: Parent Pat's only child
    await coach.getByRole('switch', { name: 'Ava returning' }).click();
    await coach.getByRole('button', { name: 'Start Spring next' }).click();
    const confirm = coach.getByRole('dialog', { name: 'Start Spring next?' });
    await expect(confirm).toContainText('1 not returning (Ava)');
    await expect(confirm).toContainText('Parent Pat loses access to the team');
    await confirm.getByRole('button', { name: 'Start Spring next' }).click();
    await expect(coach).toHaveURL(/\/field$/, { timeout: 20_000 });
    // a clean template on the Field, Ava gone from the roster
    await expect(coach.locator('.qcard').first().locator('.slot .shirt.open')).toHaveCount(7);
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    await expect(coach.locator('.group').getByRole('link', { name: /Ava/ })).toHaveCount(0);
    // Stats: the new season is empty; the past season is still there, read-only
    await coach.goto('/team?view=season');
    await coach.getByRole('radio', { name: 'Season' }).click();
    await expect(coach.getByText(/0 games in Spring next/)).toBeVisible();
    await coach.getByLabel('Season', { exact: true }).selectOption({ index: 1 }); // newest first: the past season
    await expect(coach.getByText(/past season, read-only/)).toBeVisible();
    await expect(coach.getByRole('link', { name: /vs Lions/ }).last()).toBeVisible();
    await coach
      .getByRole('link', { name: /vs Lions/ })
      .last()
      .click();
    await expect(coach.getByText('Past season · read-only', { exact: false })).toBeVisible();
    await expect(coach.getByRole('button', { name: /Add goal|Add score/ })).toHaveCount(0);
    // Parent Pat is out; the admin can switch the season back
    await parent.goto('/home');
    await expect(parent).toHaveURL(/\/welcome$/, { timeout: 20_000 });
    await coach.goto('/admin');
    await coach
      .getByRole('link', { name: new RegExp(teamName) })
      .first()
      .click();
    await expect(coach.getByText('Seasons')).toBeVisible();
    await coach.getByRole('button', { name: 'Make current' }).first().click();
    const sheet = coach.getByRole('dialog', { name: /the current season\?/ });
    await sheet.getByRole('button', { name: 'Make current' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'is current' })).toBeVisible();
    await coach.goto('/team?view=season');
    await expect(coach.getByText(/2 games in \d{4} season/)).toBeVisible();
  });

  test('switching back to periods brings back the four quarter cards, untouched', async () => {
    await coach.goto('/settings/team');
    const saved = teamSaved(coach);
    await coach
      .getByRole('radiogroup', { name: 'Track playing time by' })
      .getByRole('radio', { name: 'Periods' })
      .click();
    await expect(coach.getByRole('status').filter({ hasText: 'Playing time by periods' })).toBeVisible();
    await saved;
    await coach.goto('/field');
    await expect(coach.locator('.qcard')).toHaveCount(4);
    await expect(coach.locator('.benchrow')).toHaveCount(4);
  });

  test('basketball quick scoring: Them at once, Us asks who scored, Team, Undo, the clock nudge, no scrolling at 375px (D108)', async () => {
    await coach.goto('/create-team');
    await coach.getByLabel('Team name').fill(`Hoops ${run}`);
    await coach.getByRole('button', { name: /^Basketball/ }).click();
    await coach.getByRole('button', { name: 'Create team' }).click();
    await expect(coach).toHaveURL(/\/field$/);
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    await coach.getByRole('button', { name: 'Edit roster' }).click();
    for (const [i, name] of ['Ada', 'Bea', 'Cam', 'Dev', 'Eve', 'Fin'].entries()) {
      await coach.getByRole('button', { name: 'Add player' }).first().click();
      const sheet = coach.getByRole('dialog', { name: 'Add player' });
      await sheet.getByLabel('First name').fill(name);
      await sheet.getByLabel('Jersey number (optional)').fill(String(i + 1));
      await sheet.getByRole('button', { name: 'Add player' }).click();
      await expect(sheet).toBeHidden();
    }
    await coach.getByRole('button', { name: 'Done' }).click();
    // the score tap with nothing scheduled: a sheet with New game only (D108)
    await coach.setViewportSize({ width: 375, height: 812 });
    await coach.goto('/field');
    await coach.getByRole('button', { name: /Start a game and record points/ }).click();
    const start = coach.getByRole('dialog', { name: 'Start a game' });
    await expect(start.getByRole('button', { name: /^Start vs/ })).toHaveCount(0);
    await start.getByRole('button', { name: 'New game' }).click();
    const form = coach.getByRole('dialog', { name: 'Start a game to record the score' });
    await form.getByLabel('Opponent').fill('Hawks');
    await form.getByRole('button', { name: 'Start game' }).click();
    // the starters are empty: the lineup check lists the open spots; Fix lineup stops the start (D109)
    const check = coach.getByRole('dialog', { name: 'Check the lineup' });
    await expect(check).toContainText('5 open spots');
    await check.getByRole('button', { name: 'Fix lineup' }).click();
    await expect(form).toBeHidden();
    await expect(coach.getByRole('heading', { level: 2, name: 'Starters' })).toBeVisible();
    await coach.locator('.actionbar').getByRole('button', { name: 'Auto-fill' }).click();
    await expect(coach.locator('.slot .shirt.open')).toHaveCount(0);
    const courtRect = async () =>
      coach.locator('.pitchwrap').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height) };
      });
    const startersCourt = await courtRect();
    await coach.getByRole('button', { name: /Start a game and record points/ }).click();
    await coach
      .getByRole('dialog', { name: 'Start a game' })
      .getByRole('button', { name: 'New game' })
      .click();
    await form.getByLabel('Opponent').fill('Hawks');
    await form.getByRole('button', { name: 'Start game' }).click();
    await expect(form).toBeHidden();
    // kickoff: the clock runs at once
    await expect(coach.locator('.gclock.run')).toBeVisible();
    await expect(coach.getByRole('group', { name: 'Quick scoring' })).toBeVisible();
    // the whole page fits: no vertical scrolling at 375 × 812
    const fits = await coach.evaluate(() => {
      const main = document.querySelector('.app-main') as HTMLElement;
      return { scroll: main.scrollHeight, inner: main.clientHeight };
    });
    expect(fits.scroll, `page scrolls: ${fits.scroll} > ${fits.inner}`).toBeLessThanOrEqual(fits.inner + 1);
    // the court keeps its starters size during the game (D112): edge to edge, same jerseys
    expect(await courtRect(), 'live court matches the starters court').toEqual(startersCourt);
    await expect(noHeaderOverlap(coach), 'basketball header overlap').resolves.toEqual([]);
    await test.info().attach('basketball-live-375', {
      body: await coach.screenshot(),
      contentType: 'image/png',
    });
    // Them: one tap
    await coach.getByRole('button', { name: 'Them +3, three-pointer' }).click();
    await expect(coach.getByLabel('Score 0 to 3. Add a score')).toBeVisible();
    await expect(coach.locator('.qslast')).toContainText('Hawks +3');
    // Us: who scored? → a jersey (after the 400 ms double-tap guard)
    await coach.waitForTimeout(500);
    await coach.getByRole('button', { name: 'Us +2, field goal' }).click();
    await expect(coach.getByText('Who scored the +2?')).toBeVisible();
    await expect(coach.locator('.slot .shirt.pickable')).toHaveCount(5);
    const first = coach.locator('.slot .shirt').first();
    const scorer = (await first.locator('.name').textContent())?.trim() ?? '';
    await first.click();
    await expect(coach.getByLabel('Score 2 to 3. Add a score')).toBeVisible();
    await expect(coach.locator('.qslast')).toContainText(new RegExp(`${scorer} \\+2`, 'i'));
    await expect(coach.locator('.slot .shirt.pickable')).toHaveCount(0);
    // Undo removes the last entry
    await coach.locator('.qslast').getByRole('button', { name: 'Undo' }).click();
    await expect(coach.getByLabel('Score 0 to 3. Add a score')).toBeVisible();
    // Team: points with no scorer (the 400 ms double-tap guard applies to every score tap)
    await coach.waitForTimeout(500);
    await coach.getByRole('button', { name: 'Us +1, free throw' }).click();
    await coach.getByRole('button', { name: 'Team', exact: true }).click();
    await expect(coach.getByLabel('Score 1 to 3. Add a score')).toBeVisible();
    await expect(coach.locator('.qslast')).toContainText('Team +1');
    // Cancel leaves scoring mode; an ordinary jersey tap still selects for a swap
    await coach.getByRole('button', { name: 'Us +3, three-pointer' }).click();
    await coach.getByRole('button', { name: 'Cancel' }).click();
    await expect(coach.locator('.slot .shirt.pickable')).toHaveCount(0);
    await first.click();
    await expect(coach.getByText(new RegExp(`Tap a bench player for ${scorer}`, 'i'))).toBeVisible();
    await first.click();
    await coach.emulateMedia({ colorScheme: 'dark' });
    await expect(noHeaderOverlap(coach), 'basketball header overlap (dark)').resolves.toEqual([]);
    await test.info().attach('basketball-live-375-dark', {
      body: await coach.screenshot(),
      contentType: 'image/png',
    });
    await coach.emulateMedia({ colorScheme: null });
    await coach.setViewportSize({ width: 412, height: 915 });
  });

  test('basketball stats: tracked in Settings, REB and AST buttons on the live court, Undo, the game page lists and edits them, the game page’s player stats show the columns (D118)', async () => {
    // nothing tracked: no stat row, no stat columns
    await coach.goto('/field');
    await expect(coach.getByRole('group', { name: 'Quick scoring' })).toBeVisible();
    await expect(coach.getByRole('group', { name: 'Stats' })).toHaveCount(0);
    await coach.goto('/settings');
    const chips = coach.getByRole('group', { name: 'Stats tracked' });
    await expect(chips.getByRole('button', { name: 'rebounds: off' })).toBeVisible();
    const savedReb = teamSaved(coach);
    await chips.getByRole('button', { name: 'rebounds: off' }).click();
    await expect(chips.getByRole('button', { name: 'rebounds: tracked' })).toBeVisible();
    await savedReb;
    const savedAst = teamSaved(coach);
    await chips.getByRole('button', { name: 'assists: off' }).click();
    await expect(chips.getByRole('button', { name: 'assists: tracked' })).toBeVisible();
    await savedAst;
    // the live court: a stat button arms a player pick like the points
    await coach.goto('/field');
    // the coach who started the game keeps its stats (D120): the bar says so and offers no takeover
    await expect(coach.getByText(/You keep the stats/)).toBeVisible();
    await expect(coach.getByRole('button', { name: 'Keep stats' })).toHaveCount(0);
    const stats = coach.getByRole('group', { name: 'Stats' });
    await expect(stats.getByRole('button')).toHaveText(['REB', 'AST']);
    await coach.waitForTimeout(500);
    await stats.getByRole('button', { name: 'REB, rebound' }).click();
    await expect(coach.getByText('Who got the rebound?')).toBeVisible();
    await expect(coach.locator('.slot .shirt.pickable')).toHaveCount(5);
    const first = coach.locator('.slot .shirt').first();
    const who = (await first.locator('.name').textContent())?.trim() ?? '';
    await first.click();
    await expect(coach.locator('.qslast')).toContainText(new RegExp(`${who} REB`, 'i'));
    await expect(coach.locator('.slot .shirt.pickable')).toHaveCount(0);
    // Undo removes the entry; a second rebound and an assist stay
    await coach.locator('.qslast').getByRole('button', { name: 'Undo' }).click();
    await expect(coach.locator('.qslast')).toHaveClass(/empty/);
    await coach.waitForTimeout(500);
    await stats.getByRole('button', { name: 'REB, rebound' }).click();
    await first.click();
    await expect(coach.locator('.qslast')).toContainText(/REB/);
    await coach.waitForTimeout(500);
    await stats.getByRole('button', { name: 'AST, assist' }).click();
    await expect(coach.getByText('Who made the assist?')).toBeVisible();
    await coach.locator('.slot .shirt').nth(1).click();
    await expect(coach.locator('.qslast')).toContainText(/AST/);
    // the game page lists them; the coach edits one after the fact
    await coach.goto('/games');
    await coach.getByRole('button', { name: /In progress · vs Hawks/ }).click();
    await expect(coach.getByText('Stats · 2')).toBeVisible();
    await expect(coach.getByText(/You keep the stats/)).toBeVisible();
    await coach
      .getByRole('button', { name: /assist/ })
      .first()
      .click();
    // the sheet is named after the kind, so its name follows the Stat radio
    const edit = coach.getByRole('dialog', { name: /^Edit (assist|rebound)$/ });
    await expect(edit).toHaveAccessibleName('Edit assist');
    await edit.getByRole('radiogroup', { name: 'Stat' }).getByRole('radio', { name: 'rebound' }).click();
    await expect(edit).toHaveAccessibleName('Edit rebound');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
    await expect(coach.getByRole('status').filter({ hasText: 'Stat updated' })).toBeVisible();
    await expect(coach.getByRole('button', { name: /rebound/ })).toHaveCount(2);
    // the game's own player stats (D135; it was Stats → Current game) show REB and AST, never STL or PF
    const head = coach.locator('.stathead');
    await expect(head).toContainText('REB');
    await expect(head).toContainText('AST');
    await expect(head).not.toContainText('STL');
    // one rebound each: the first jersey's own, and the assist edited into a rebound
    await expect(
      coach.locator('.prow', { hasText: who }).locator('.stat[aria-label^="Rebounds"]'),
    ).toHaveText('1');
    await expect(coach.locator('.prow .stat[aria-label="Rebounds: 1"]')).toHaveCount(2);
  });

  test('softball: a team on innings with the diamond, the Lineup tab and the baseball tests; Fielders 10 adds a fourth outfielder (D119)', async () => {
    await coach.goto('/create-team');
    await coach.getByLabel('Team name').fill(`Comets ${run}`);
    await coach.getByRole('button', { name: /^Softball/ }).click();
    await expect(coach.getByText(/Defaults for softball: 9 in the field/)).toBeVisible();
    await coach.getByRole('button', { name: 'Create team' }).click();
    await expect(coach).toHaveURL(/\/field$/);
    // innings, not the clock: period cards, a Lineup tab, the diamond
    await expect(coach.locator('.qcard')).toHaveCount(6);
    const nav = coach.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Diamond' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Lineup' })).toBeVisible();
    await expect(coach.locator('.stage.softball img.pitch').first()).toHaveAttribute('src', /baseball-persp/);
    await expect(coach.locator('.qcard').first().locator('.slot .shirt')).toHaveCount(9);
    // the baseball skill tests
    await coach.goto('/settings/skills');
    await expect(coach.getByText('Tee contact')).toBeVisible();
    // Fielders: 10 adds a fourth outfielder
    await coach.goto('/settings/team');
    const fielders = coach.getByRole('radiogroup', { name: 'Fielders' });
    await expect(fielders.getByRole('radio', { name: '9' })).toHaveAttribute('aria-checked', 'true');
    const saved = teamSaved(coach);
    await fielders.getByRole('radio', { name: '10' }).click();
    await expect(coach.getByRole('status').filter({ hasText: '10 in the field' })).toBeVisible();
    await saved;
    await expect(coach.getByText(/4 outfielders · Rover infield/)).toBeVisible();
    await coach.goto('/field');
    await expect(coach.locator('.qcard').first().locator('.slot .shirt')).toHaveCount(10);
    await expect(
      coach
        .locator('.qcard')
        .first()
        .getByRole('button', { name: /LEFT CTR: open/ }),
    ).toBeVisible();
    await coach.goto('/settings/team');
    const back = teamSaved(coach);
    await fielders.getByRole('radio', { name: '9' }).click();
    await back;
    await coach.goto('/field');
    await expect(coach.locator('.qcard').first().locator('.slot .shirt')).toHaveCount(9);
    // a coach with a linked child: the child's tab takes the Lineup tab's place, and the batting order
    // is a view of the Diamond tab that Back from "Edit order" returns to (D135, D136)
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    await coach.getByRole('button', { name: 'Edit roster' }).click();
    await coach.getByRole('button', { name: 'Add player' }).first().click();
    const add = coach.getByRole('dialog', { name: 'Add player' });
    await add.getByLabel('First name').fill('Kit');
    await add.getByRole('button', { name: 'Add player' }).click();
    await expect(add).toBeHidden();
    await coach.goto('/settings/members');
    await coach.locator('.newmember').getByRole('button', { name: 'Pick child' }).click();
    await coach.getByRole('switch', { name: 'Kit is their child' }).click();
    await coach.getByRole('button', { name: 'Save and confirm' }).click();
    await expect(nav.getByRole('link', { name: 'Kit' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Lineup' })).toHaveCount(0);
    await nav.getByRole('link', { name: 'Diamond' }).click();
    await coach.getByRole('radio', { name: 'Batting order' }).click();
    await expect(coach).toHaveURL(/\/field\?view=lineup$/);
    await coach.getByRole('button', { name: 'Edit order' }).click();
    await expect(coach.getByRole('heading', { level: 1, name: 'Edit order' })).toBeVisible();
    await coach.getByRole('button', { name: 'Batting order' }).click();
    await expect(coach).toHaveURL(/\/field\?view=lineup$/);
    await expect(coach.getByRole('radio', { name: 'Batting order' })).toHaveAttribute('aria-checked', 'true');
    await expect(coach.getByRole('button', { name: 'Edit order' })).toBeVisible();
    // opened directly, with no page to go back to, the link still leads to the Batting order view
    await coach.goto('/lineup/order');
    await coach.getByRole('link', { name: 'Batting order' }).click();
    await expect(coach).toHaveURL(/\/field\?view=lineup$/);
  });

  test('volleyball: six in rotation spots, they serve, our side-out point rotates through the bench with the ball on the new server, Undo puts it back; sets in Team setup (D121)', async () => {
    await coach.setViewportSize({ width: 390, height: 844 });
    await coach.goto('/create-team');
    await coach.getByLabel('Team name').fill(`Spikers ${run}`);
    await coach.getByRole('button', { name: /^Volleyball/ }).click();
    await expect(coach.getByText(/Defaults for volleyball: 6 on the court, 3 sets/)).toBeVisible();
    await coach.getByRole('button', { name: 'Create team' }).click();
    await expect(coach).toHaveURL(/\/field$/);
    const nav = coach.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Court' })).toBeVisible();
    await expect(coach.locator('.stage.volleyball img.pitch').first()).toHaveAttribute(
      'src',
      /volleyball-persp/,
    );
    await expect(coach.locator('.standing')).toHaveCount(1);
    await coach.goto('/team');
    await coach.getByRole('radio', { name: 'Roster' }).click();
    await coach.getByRole('button', { name: 'Edit roster' }).click();
    for (const [i, name] of ['Ava', 'Bea', 'Cleo', 'Dot', 'Elle', 'Fay', 'Gia'].entries()) {
      await coach.getByRole('button', { name: 'Add player' }).first().click();
      const sheet = coach.getByRole('dialog', { name: 'Add player' });
      await sheet.getByLabel('First name').fill(name);
      await sheet.getByLabel('Jersey number (optional)').fill(String(i + 1));
      await sheet.getByRole('button', { name: 'Add player' }).click();
      await expect(sheet).toBeHidden();
    }
    // no Positions screen for volleyball
    await expect(coach.getByRole('button', { name: 'Positions' })).toHaveCount(0);
    await coach.getByRole('button', { name: 'Done' }).click();
    // starters by hand: Ava–Fay in spots 1–6, Gia on the bench
    await coach.goto('/field');
    await expect(coach.getByRole('heading', { level: 2, name: 'Starters' })).toBeVisible();
    await expect(coach.locator('.slot .shirt')).toHaveCount(6);
    for (const [i, name] of ['Ava', 'Bea', 'Cleo', 'Dot', 'Elle', 'Fay'].entries()) {
      await coach.locator('.slot .shirt').nth(i).click();
      await coach.getByRole('button', { name: new RegExp(`^Bench: ${name}`) }).click();
      await expect(coach.locator('.slot .shirt').nth(i)).toContainText(name);
    }
    await expect(coach.getByRole('button', { name: /^Bench: Gia/ })).toBeVisible();
    // start: no clock runs, the point bar is there, nobody serves yet
    await coach.getByRole('button', { name: /Start a game and record sets/ }).click();
    await coach
      .getByRole('dialog', { name: 'Start a game' })
      .getByRole('button', { name: 'New game' })
      .click();
    const form = coach.getByRole('dialog', { name: 'Start a game to record the score' });
    await form.getByLabel('Opponent').fill('Diggers');
    await form.getByRole('button', { name: 'Start game' }).click();
    await expect(form).toBeHidden();
    await expect(coach.getByRole('heading', { level: 2, name: 'Set 1' })).toBeVisible();
    await expect(coach.locator('.gclock')).toHaveCount(0);
    const bar = coach.getByRole('group', { name: 'Volleyball scoring' });
    await expect(bar).toBeVisible();
    await expect(coach.locator('.ballbadge')).toHaveCount(0);
    // they serve; their point never rotates us
    await bar.getByRole('button', { name: 'Them serve' }).click();
    await expect(bar.getByRole('button', { name: 'Them serve, serving' })).toBeVisible();
    await bar.getByRole('button', { name: /^Point for Diggers/ }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Diggers · 0–1' })).toBeVisible();
    await expect(coach.getByLabel(/^Score 0 to 1/)).toBeVisible();
    await expect(coach.locator('.slot .shirt').first()).toContainText('Ava');
    // our point on their serve: a side-out. Bea (spot 2) goes to the bench, Gia comes in as the server
    // (the 400 ms double-tap guard on score buttons, as in the basketball flow)
    await coach.waitForTimeout(500);
    await bar.getByRole('button', { name: /^Point for us/ }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Side-out · 1–1 · rotated' })).toBeVisible();
    await expect(coach.locator('.slot .shirt').first()).toContainText('Gia');
    await expect(coach.locator('.slot .shirt').nth(1)).toContainText('Cleo');
    await expect(coach.locator('.slot .shirt').nth(5)).toContainText('Ava');
    await expect(coach.locator('.ballbadge')).toHaveCount(1);
    await expect(coach.getByRole('button', { name: /^RIGHT BACK: Gia, serving/ })).toBeVisible();
    await expect(coach.getByRole('button', { name: /^Bench: Bea/ })).toBeVisible();
    await expect(bar.getByRole('button', { name: 'Us serve, serving' })).toBeVisible();
    // Undo takes the point, the rotation and the serve back
    await bar.getByRole('button', { name: 'Undo' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Point undone' })).toBeVisible();
    await expect(coach.locator('.slot .shirt').first()).toContainText('Ava');
    await expect(coach.getByRole('button', { name: /^Bench: Gia/ })).toBeVisible();
    await expect(coach.getByLabel(/^Score 0 to 1/)).toBeVisible();
    await expect(coach.locator('.ballbadge')).toHaveCount(0);
    // the court fits a phone screen without scrolling, like basketball (D108)
    const fits = await coach
      .locator('main')
      .evaluate((main) => ({ scroll: main.scrollHeight, inner: main.clientHeight }));
    expect(fits.scroll, `page scrolls: ${fits.scroll} > ${fits.inner}`).toBeLessThanOrEqual(fits.inner + 1);
    await test.info().attach('volleyball-live-390', {
      body: await coach.screenshot(),
      contentType: 'image/png',
    });
    // the game page: playing time in points
    await coach.goto('/games');
    await coach.getByRole('button', { name: /In progress · vs Diggers/ }).click();
    await expect(coach.getByText('Playing time · live')).toBeVisible();
    await expect(coach.getByText(/1 pt$/).first()).toBeVisible();
    // Team setup: sets and the bench rotation rules
    await coach.goto('/settings/team');
    await expect(coach.getByRole('group', { name: 'Sets' })).toBeVisible();
    await expect(coach.getByRole('switch', { name: 'Rotate through bench' })).toBeChecked();
    await expect(coach.getByRole('group', { name: 'Exit spot' })).toBeVisible();
    await expect(coach.getByRole('radiogroup', { name: 'Track playing time by' })).toHaveCount(0);
    await coach.setViewportSize({ width: 1280, height: 900 });
  });

  test('hockey: six on the ice with three periods, Auto-fill leaves the goalie, a saved forward line goes on in one tap and Undo takes it back (D122)', async () => {
    await coach.goto('/create-team');
    await coach.getByLabel('Team name').fill(`Blades ${run}`);
    await coach.getByRole('button', { name: /^Hockey/ }).click();
    await expect(
      coach.getByText(/Defaults for hockey: 6 on the ice including the goalkeeper, 3 periods/),
    ).toBeVisible();
    await coach.getByRole('button', { name: 'Create team' }).click();
    await expect(coach).toHaveURL(/\/field$/);
    const nav = coach.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Rink' })).toBeVisible();
    await expect(coach.locator('.stage.hockey img.pitch').first()).toHaveAttribute('src', /hockey-persp/);
    const addPlayers = async (names: readonly string[], firstNumber: number) => {
      await coach.goto('/team');
      await coach.getByRole('radio', { name: 'Roster' }).click();
      await coach.getByRole('button', { name: 'Edit roster' }).click();
      for (const [i, name] of names.entries()) {
        await coach.getByRole('button', { name: 'Add player' }).first().click();
        const sheet = coach.getByRole('dialog', { name: 'Add player' });
        await sheet.getByLabel('First name').fill(name);
        await sheet.getByLabel('Jersey number (optional)').fill(String(firstNumber + i));
        await sheet.getByRole('button', { name: 'Add player' }).click();
        await expect(sheet).toBeHidden();
      }
    };
    // Six players first, so the starting six never include the forward line added below. Auto-fill
    // breaks ties at random and knows nothing of saved lines: with all nine on the roster it could
    // start a Second-line forward on defense or in the net, and that spot is then left open (as
    // designed) when the line goes on, which is not what this flow is about.
    await addPlayers(['Ace', 'Bo', 'Cy', 'Dax', 'Eli', 'Finn'], 1);
    // Auto-fill on the rink leaves the goalie open; the coach places the one left on the bench by hand
    await coach.goto('/field');
    await expect(coach.locator('.slot .shirt')).toHaveCount(6);
    await coach.locator('.actionbar').getByRole('button', { name: 'Auto-fill' }).click();
    await expect(coach.locator('.slot .shirt.open')).toHaveCount(1);
    await expect(coach.getByRole('button', { name: /^GOALIE: open/ })).toBeVisible();
    await coach.getByRole('button', { name: /^GOALIE: open/ }).click();
    await coach
      .getByRole('button', { name: /^Bench: / })
      .first()
      .click();
    await expect(coach.locator('.slot .shirt.open')).toHaveCount(0);
    // the Lines screen: F2 is Gus, Hal, Ike, who all start on the bench
    await addPlayers(['Gus', 'Hal', 'Ike'], 7);
    await coach.getByRole('button', { name: 'Lines' }).click();
    await expect(coach).toHaveURL(/\/team\/lines$/);
    const f2 = coach.getByRole('group', { name: 'F2' });
    await f2.getByLabel('F2 name').fill('Second');
    await f2.getByLabel('F2 LW').selectOption({ label: '#7 Gus' });
    await f2.getByLabel('F2 C').selectOption({ label: '#8 Hal' });
    await f2.getByLabel('F2 RW').selectOption({ label: '#9 Ike' });
    await coach.waitForTimeout(600);
    await coach.reload();
    await expect(coach.getByRole('group', { name: 'F2' }).getByLabel('F2 LW')).toHaveValue(/./);
    await coach.goto('/field');
    await expect(coach.locator('.slot .shirt')).toHaveCount(6);
    await expect(coach.locator('.slot .shirt.open')).toHaveCount(0);
    for (const name of ['Gus', 'Hal', 'Ike']) {
      await expect(coach.getByRole('button', { name: new RegExp(`^Bench: .*${name}`) })).toBeVisible();
    }
    const goalie = (await coach.getByRole('button', { name: /^GOALIE: / }).getAttribute('aria-label')) ?? '';
    // start the game: the clock runs; the lines row sits under the bench
    await coach.getByRole('button', { name: /Start a game and record goals/ }).click();
    await coach
      .getByRole('dialog', { name: 'Start a game' })
      .getByRole('button', { name: 'New game' })
      .click();
    const form = coach.getByRole('dialog', { name: 'Start a game to record the score' });
    await form.getByLabel('Opponent').fill('Sharks');
    await form.getByRole('button', { name: 'Start game' }).click();
    await expect(form).toBeHidden();
    await expect(coach.locator('.gclock.run')).toBeVisible();
    await expect(coach.getByRole('heading', { level: 2, name: 'P1' })).toBeVisible();
    const lines = coach.getByRole('group', { name: 'Lines' });
    await expect(lines.getByRole('button')).toHaveText(['Second']);
    const wingBefore =
      (await coach.getByRole('button', { name: /^LEFT WING: / }).getAttribute('aria-label')) ?? '';
    await lines.getByRole('button', { name: 'Forward line Second on' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Second on' })).toBeVisible();
    await expect(coach.getByRole('button', { name: /^LEFT WING: Gus/ })).toBeVisible();
    await expect(coach.getByRole('button', { name: /^CENTER: Hal/ })).toBeVisible();
    await expect(coach.getByRole('button', { name: /^RIGHT WING: Ike/ })).toBeVisible();
    // the goalie and the pair are untouched
    await expect(coach.getByRole('button', { name: new RegExp(`^${goalie.split(',')[0]}`) })).toBeVisible();
    await expect(coach.locator('.slot .shirt.open')).toHaveCount(0);
    // one Undo takes the whole change back
    await coach.locator('.actionbar').getByRole('button', { name: 'Undo' }).click();
    await expect(coach.getByRole('status').filter({ hasText: 'Last change undone' })).toBeVisible();
    await expect(
      coach.getByRole('button', { name: new RegExp(`^${wingBefore.split(',')[0]}`) }),
    ).toBeVisible();
  });
});

/** Pairs of header chips whose boxes overlap, or chips outside the card: empty when the bar is clean (D108). */
async function noHeaderOverlap(page: Page): Promise<string[]> {
  const sels = ['.qhead h2', '.qhead .openpill', '.qhead .sel', '.qhead .pill', '.gclock', '.qhead .score'];
  const boxes: { sel: string; x: number; y: number; w: number; h: number }[] = [];
  for (const sel of sels) {
    const loc = page.locator(sel).first();
    if ((await loc.count()) === 0) continue;
    const b = await loc.boundingBox();
    if (b && b.width > 0 && b.height > 0) boxes.push({ sel, x: b.x, y: b.y, w: b.width, h: b.height });
  }
  const card = await page.locator('.qcard').first().boundingBox();
  const bad: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    if (!a) continue;
    if (card && a.x + a.w > card.x + card.width + 1) bad.push(`${a.sel} past the card edge`);
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (!b) continue;
      const apart =
        a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1 || a.y + a.h <= b.y + 1 || b.y + b.h <= a.y + 1;
      if (!apart) bad.push(`${a.sel} × ${b.sel}`);
    }
  }
  return bad;
}

/** Pick a player button in the goal sheet (D96); bench players sit behind a toggle. */
async function pickPlayer(sheet: Locator, group: string, name: string) {
  const radio = sheet.getByRole('radiogroup', { name: group }).getByRole('radio', { name });
  if ((await radio.count()) === 0) await sheet.getByRole('button', { name: /Show bench players/ }).click();
  await radio.click();
}

async function fresh(browser: Browser): Promise<[BrowserContext, Page]> {
  const ctx = await browser.newContext();
  return [ctx, await ctx.newPage()];
}

async function signUp(page: Page, name: string, email: string) {
  await page.goto('/signup');
  await expect(page.getByRole('heading', { level: 1, name: 'Create account' })).toBeVisible();
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/welcome$/, { timeout: 20_000 });
}
