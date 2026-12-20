import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * #38 acceptance, against the built site: header collapse, the
 * rotating Hotline bar, the Hotline panel, copy messages, home page
 * reveals, the tourism hero crossfade, reduced motion, and pages
 * without JavaScript. Timers run on Playwright's fake clock.
 */

const HOTLINES = 9;

/** Load a page with a fake clock, and let its idle work finish. */
async function open(page: Page, path: string): Promise<void> {
  // No live feeds: the header falls back to its default values.
  await page.route(/open-meteo|exchangerate-api/, route => route.abort());
  await page.clock.install();
  await page.goto(path);
}

const bar = (page: Page) => page.locator('[data-hotline-bar]');
const shownHotlines = (page: Page) =>
  bar(page).locator('li:not([inert])').allInnerTexts();
const panel = (page: Page) => page.getByRole('dialog', { name: 'Hotlines' });
const toast = (page: Page) => page.locator('[data-hotline-toast]');
const noOverflow = (page: Page) =>
  page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth
  );

async function breakClipboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    Object.defineProperty(document, 'execCommand', { value: () => false });
  });
}

async function recordClipboard(page: Page): Promise<() => Promise<unknown>> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          (window as unknown as { copied: string }).copied = text;
        },
      },
    });
  });
  return () =>
    page.evaluate(() => (window as unknown as { copied?: string }).copied);
}

test.describe('header collapse', () => {
  test('the bars scroll away, the phone button stays, and the bars return at the top', async ({
    page,
  }) => {
    await open(page, '/');
    const phone = page
      .getByRole('banner')
      .getByRole('link', { name: 'Hotlines', exact: true });
    const forex = page.locator('[data-header-forex]');
    await expect(bar(page)).toBeInViewport();

    await page.mouse.wheel(0, 900);
    await expect(bar(page)).not.toBeInViewport();
    await expect(forex).not.toBeInViewport();
    await expect(phone).toBeInViewport();

    // Scrolling up in the middle of the page does not bring them back.
    await page.mouse.wheel(0, -300);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600);
    await expect(bar(page)).not.toBeInViewport();

    await page.mouse.wheel(0, -900);
    await expect(bar(page)).toBeInViewport({ ratio: 1 });
    await expect(forex).toBeInViewport();
  });

  test('keyboard focus in a hidden bar brings the bars back', async ({
    page,
  }) => {
    await open(page, '/');
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect(bar(page)).not.toBeInViewport();
    await page.getByRole('link', { name: 'BetterAllen home' }).focus();
    await page.keyboard.press('Shift+Tab');
    const all = bar(page).getByRole('link', { name: 'All hotlines' });
    await expect(all).toBeFocused();
    await expect(all).toBeInViewport({ ratio: 1 });
  });
});

for (const width of [320, 375, 768, 1024, 1280]) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test('the bar shows every Hotline in groups that fit', async ({ page }) => {
      for (const path of ['/', '/fil/']) {
        await open(page, path);
        expect(await noOverflow(page)).toBe(true);
        await expect
          .poll(async () => (await shownHotlines(page)).length)
          .toBeLessThan(HOTLINES);

        const seen = new Set<string>();
        const first = await shownHotlines(page);
        for (let step = 0; step < HOTLINES; step += 1) {
          const group = await shownHotlines(page);
          group.forEach(text => seen.add(text));
          // Each shown Hotline is completely inside the bar.
          await expect
            .poll(() =>
              bar(page)
                .locator('[data-hotline-viewport]')
                .evaluate(viewport => {
                  const box = viewport.getBoundingClientRect();
                  return [
                    ...viewport.querySelectorAll('li:not([inert])'),
                  ].every(item => {
                    const { left, right } = item.getBoundingClientRect();
                    return left >= box.left - 1 && right <= box.right + 1;
                  });
                })
            )
            .toBe(true);
          await page.clock.runFor(5_000);
          if ((await shownHotlines(page))[0] === first[0]) break;
        }
        expect(seen.size).toBe(HOTLINES);
      }
    });
  });
}

test.describe('Hotline bar rotation', () => {
  const expectHeld = async (page: Page) => {
    const before = await shownHotlines(page);
    await page.clock.runFor(16_000);
    expect(await shownHotlines(page)).toEqual(before);
  };
  const expectRotates = async (page: Page) => {
    const before = await shownHotlines(page);
    await page.clock.runFor(5_100);
    expect(await shownHotlines(page)).not.toEqual(before);
  };
  const ready = (page: Page) =>
    expect(
      bar(page).getByRole('button', { name: 'Pause hotline rotation' })
    ).toBeVisible();

  test('the button pauses and restarts it', async ({ page }) => {
    await open(page, '/contact');
    await ready(page);
    await expectRotates(page);
    await bar(page)
      .getByRole('button', { name: /^Pause/ })
      .click();
    await expectHeld(page);
    await bar(page).getByRole('button', { name: /^Play/ }).click();
    await expectRotates(page);
  });

  test('hover and keyboard focus hold it; a mouse click does not', async ({
    page,
  }) => {
    await recordClipboard(page);
    await open(page, '/contact');
    await ready(page);
    const item = () => bar(page).locator('li:not([inert]) button').first();

    await item().hover();
    await expectHeld(page);
    await page.mouse.move(400, 500);
    await expectRotates(page);

    await item().click();
    await page.mouse.move(400, 500);
    await expectRotates(page);

    await page.keyboard.press('Tab');
    await item().focus();
    await expectHeld(page);
    await item().blur();
    await expectRotates(page);
  });

  test('a touch holds it', async ({ page }) => {
    await open(page, '/contact');
    await ready(page);
    const viewport = bar(page).locator('[data-hotline-viewport]');
    await viewport.dispatchEvent('pointerenter', { pointerType: 'touch' });
    await expectHeld(page);
    await viewport.dispatchEvent('pointerleave', { pointerType: 'touch' });
    await expectRotates(page);
  });
});

test.describe('copy and call', () => {
  test('a click in the bar copies the number and says so', async ({ page }) => {
    const copied = await recordClipboard(page);
    await open(page, '/');
    await page.getByRole('button', { name: /^Police Station:/ }).click();
    await expect(toast(page)).toHaveText(
      'Police Station number copied: 09164742061'
    );
    expect(await copied()).toBe('09164742061');
    await page.clock.runFor(5_000);
    await expect(toast(page)).toBeEmpty();
  });

  test('without the clipboard API, the fallback copies in page and panel', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
      document.addEventListener('copy', () => {
        (window as unknown as { copied: string }).copied = String(
          (document.activeElement as HTMLTextAreaElement).value
        );
      });
    });
    const copied = () =>
      page.evaluate(() => (window as unknown as { copied?: string }).copied);
    await open(page, '/contact');
    const copy = (scope: Locator, name: string) =>
      scope.getByRole('button', { name: `Copy ${name} number` }).click();

    await copy(page.getByRole('main'), 'Fire Station');
    await expect(toast(page)).toContainText('Fire Station number copied');
    expect(await copied()).toBe('09154781077');

    await bar(page).getByRole('link', { name: 'All hotlines' }).click();
    await copy(panel(page), 'Coast Guard');
    await expect(panel(page).getByRole('status')).toContainText(
      'Coast Guard number copied'
    );
    expect(await copied()).toBe('09178180978');
    await expect(page.locator('textarea')).toHaveCount(0);
  });

  test('a failed copy says so and shows the number', async ({ page }) => {
    await breakClipboard(page);
    await open(page, '/government/hotlines');
    await page
      .getByRole('main')
      .getByRole('button', { name: 'Copy K9 Unit number' })
      .click();
    await expect(toast(page)).toHaveText(
      'Could not copy. K9 Unit: 09178004989'
    );
  });

  test('messages and labels are in Filipino on /fil/', async ({ page }) => {
    await recordClipboard(page);
    await open(page, '/fil/contact');
    const main = page.getByRole('main');
    await expect(
      main.getByRole('link', { name: 'Tawagan ang K9 Unit sa 09178004989' })
    ).toHaveAttribute('href', 'tel:09178004989');
    await main
      .getByRole('button', { name: 'Kopyahin ang numero ng K9 Unit' })
      .click();
    await expect(toast(page)).toHaveText(
      'Nakopya ang numero ng K9 Unit: 09178004989'
    );
  });
});

test.describe('Hotline panel', () => {
  test('both buttons open it with every Hotline; Escape returns focus', async ({
    page,
  }) => {
    await recordClipboard(page);
    await open(page, '/');
    const openers = [
      bar(page).getByRole('link', { name: 'All hotlines' }),
      page
        .getByRole('banner')
        .getByRole('link', { name: 'Hotlines', exact: true }),
    ];
    for (const opener of openers) {
      await opener.click();
      await expect(panel(page)).toBeVisible();
      await expect(opener).toHaveAttribute('aria-expanded', 'true');
      await expect(panel(page).getByRole('listitem')).toHaveCount(HOTLINES);
      await expect(
        panel(page).getByRole('link', { name: /^Call/ })
      ).toHaveCount(HOTLINES);
      await page.keyboard.press('Escape');
      await expect(panel(page)).toBeHidden();
      await expect(opener).toBeFocused();
    }
    await expect(page).toHaveURL(/\/$/);

    await openers[1].click();
    await panel(page)
      .getByRole('button', { name: 'Copy MDRRMO number' })
      .click();
    await expect(panel(page).getByRole('status')).toHaveText(
      'MDRRMO number copied: 09617609997'
    );
    await expect(toast(page)).toBeEmpty();
    await panel(page).getByRole('button', { name: 'Close hotlines' }).click();
    await expect(panel(page)).toBeHidden();

    // A click on the backdrop closes it too.
    await openers[1].click();
    await page.mouse.click(5, 400);
    await expect(panel(page)).toBeHidden();
  });

  test.describe('on a small phone', () => {
    test.use({ viewport: { width: 320, height: 568 } });

    test('the phone button opens it without overflow', async ({ page }) => {
      await open(page, '/');
      await page
        .getByRole('banner')
        .getByRole('link', { name: 'Hotlines', exact: true })
        .click();
      await expect(panel(page)).toBeInViewport({ ratio: 1 });
      expect(
        await panel(page)
          .getByRole('list')
          .evaluate(el => el.scrollWidth <= el.clientWidth)
      ).toBe(true);
    });
  });
});

test.describe('home page reveals', () => {
  test('the hero search card drops in', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('hero-search-card')).toHaveCSS(
      'animation-name',
      'dropIn'
    );
  });

  test('elements below the viewport fade in once, on first view', async ({
    page,
  }) => {
    await open(page, '/');
    const heading = page
      .locator('[data-reveal]')
      .filter({ hasText: 'Office Hours' });
    await expect(heading).toHaveCSS('opacity', '0');
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toHaveCSS('opacity', '1');
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(heading).not.toBeInViewport();
    await expect(heading).toHaveCSS('opacity', '1');
  });

  test('no other page has them', async ({ page }) => {
    for (const path of ['/services', '/tourism', '/contact']) {
      await page.goto(path);
      await expect(page.locator('[data-reveal]')).toHaveCount(0);
    }
  });
});

test.describe('tourism hero', () => {
  const photos = (page: Page) => page.locator('[data-hero-photos] img');
  const active = (page: Page) =>
    photos(page).evaluateAll(all =>
      all.findIndex(photo => photo.hasAttribute('data-active'))
    );

  /** The other photos load after the page is loaded and idle. */
  const loadPhotos = async (page: Page, count: number) => {
    await page.waitForLoadState('load');
    await page.clock.runFor(2_100);
    await expect(photos(page)).toHaveCount(count);
    await photos(page).evaluateAll(all =>
      Promise.allSettled(all.map(photo => (photo as HTMLImageElement).decode()))
    );
  };

  test('only the first photo is in the page; the rest crossfade and can pause', async ({
    page,
  }) => {
    await open(page, '/tourism');
    const pause = page.getByRole('button', { name: 'Pause photos' });
    await expect(photos(page)).toHaveCount(1);
    await expect(pause).toBeHidden();

    await loadPhotos(page, 5);
    await expect(pause).toBeVisible();
    expect(await active(page)).toBe(0);
    for (const index of [1, 2, 3, 4, 0]) {
      await page.clock.runFor(5_000);
      expect(await active(page)).toBe(index);
    }
    await expect(photos(page).nth(0)).toHaveCSS('opacity', '1');
    await expect(photos(page).nth(4)).toHaveCSS('opacity', '0');

    await pause.click();
    await page.clock.runFor(20_000);
    expect(await active(page)).toBe(0);
    await page.getByRole('button', { name: 'Play photos' }).click();
    await page.clock.runFor(5_000);
    expect(await active(page)).toBe(1);
  });

  test('a photo that fails to load is skipped', async ({ page }) => {
    await page.route(/sigad/, route => route.abort());
    await open(page, '/tourism');
    await page.waitForLoadState('load');
    await page.clock.runFor(2_100);
    await expect(photos(page)).toHaveCount(4);
  });
});

test('the forex line changes with a fade', async ({ page }) => {
  await open(page, '/');
  const forex = page.locator('[data-header-forex]');
  await expect(forex).toContainText('USD');
  await page.clock.runFor(5_000);
  await expect(forex).toContainText('EUR');
  expect(await forex.evaluate(el => el.getAnimations().length)).toBe(1);
});

test('pages opt in to native view transitions', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() =>
    window.addEventListener('pageswap', event =>
      sessionStorage.setItem('transition', String(!!event.viewTransition))
    )
  );
  await page.getByRole('link', { name: 'View all contact' }).first().click();
  await expect(page).toHaveURL(/\/contact/);
  expect(await page.evaluate(() => sessionStorage.getItem('transition'))).toBe(
    'true'
  );
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('nothing is hidden, moves, or rotates by itself', async ({ page }) => {
    await open(page, '/');
    await expect(page.locator('[data-reveal-pending]')).toHaveCount(0);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);

    const play = bar(page).getByRole('button', {
      name: 'Play hotline rotation',
    });
    await expect(play).toBeVisible();
    const first = await shownHotlines(page);
    await page.clock.runFor(16_000);
    expect(await shownHotlines(page)).toEqual(first);
    await expect(page.locator('[data-header-forex]')).toContainText('USD');

    // Play opts in, and the groups change without movement.
    await play.click();
    await page.clock.runFor(5_000);
    expect(await shownHotlines(page)).not.toEqual(first);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('the hero stays on photo 1 and loads the rest only on play', async ({
    page,
  }) => {
    await open(page, '/tourism');
    await page.waitForLoadState('load');
    const photos = page.locator('[data-hero-photos] img');
    await page.clock.runFor(20_000);
    await expect(photos).toHaveCount(1);
    await page.getByRole('button', { name: 'Play photos' }).click();
    await expect(photos).toHaveCount(5);
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('content is visible, and Hotlines are links', async ({ page }) => {
    await page.goto('/');
    for (const element of await page.locator('[data-reveal]').all()) {
      await expect(element).toHaveCSS('opacity', '1');
    }
    await expect(
      bar(page).getByRole('link', { name: /Police Station/ })
    ).toHaveAttribute('href', 'tel:09164742061');
    await expect(
      bar(page).getByRole('button', { includeHidden: false })
    ).toHaveCount(0);
    await page
      .getByRole('banner')
      .getByRole('link', { name: 'Hotlines', exact: true })
      .click();
    await expect(page).toHaveURL(/\/government\/hotlines/);
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Copy' })
    ).toHaveCount(0);

    await page.goto('/');
    await bar(page).getByRole('link', { name: 'All hotlines' }).click();
    await expect(page).toHaveURL(/\/government\/hotlines/);
  });
});
