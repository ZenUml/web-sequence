import { expect, test } from '@playwright/test';

const policyPath = '/privacy-policy/privacy-policy.html';

test.skip(!process.env.PW_BASE_URL, 'Requires Firebase Hosting redirect rules');

for (const path of ['/privacy-policy', '/privacy-policy/']) {
  test(`${path} permanently redirects to the privacy policy @smoke`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 });

    expect(response.status()).toBe(301);
    const location = response.headers().location;
    expect(location).toBeTruthy();
    expect(new URL(location, response.url()).href).toBe(new URL(policyPath, response.url()).href);
  });
}

test('the privacy policy serves directly @smoke', async ({ request }) => {
  const response = await request.get(policyPath, { maxRedirects: 0 });

  expect(response.status()).toBe(200);
  expect(await response.text()).toContain('<h1>ZenUML Privacy Policy</h1>');
});
