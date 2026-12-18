import { loadConfig } from './config';

describe('loadConfig', () => {
  const build = {
    VITE_API_URL: '',
    VITE_AUTH_AUTHORITY: 'http://localhost:41412/realms/fire',
    VITE_AUTH_CLIENT_ID: 'fire-web',
  };

  it('uses build-time values', () => {
    expect(loadConfig({}, build)).toEqual({
      apiUrl: '',
      authAuthority: 'http://localhost:41412/realms/fire',
      authClientId: 'fire-web',
    });
  });

  it('lets runtime values win and trims the trailing slash', () => {
    expect(
      loadConfig({ apiUrl: 'https://fire.example.com/' }, build).apiUrl,
    ).toBe('https://fire.example.com');
  });

  it('refuses invalid settings', () => {
    expect(() => loadConfig({ authAuthority: 'not a url' }, build)).toThrow(
      /authAuthority/,
    );
    expect(() =>
      loadConfig({}, { ...build, VITE_AUTH_CLIENT_ID: undefined }),
    ).toThrow(/authClientId/);
  });
});
