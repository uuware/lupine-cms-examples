import { Platform, webEnv } from 'lupine.native.core';
import { CmsApp, setCmsPack, setCmsServer } from 'lupine.cms';
// the pages that everybody may see, as published when the app was built (npm run shop:pack)
import pages from './pages.lcp';
import './look';

// The site is the app: every path is a page of the CMS (made in the designer at /admin), without code of its own (the
// cart is local.cart, kept on the device by the actions of the pages). In the browser the pages come
// from the site itself. A native app asks the server of WEB.API_BASE_URL (or cms-shop.WEB.API_BASE_URL) of the env file
// of its build (lupine-native --env: .env.development, .env.mobile for the apps of the stores; the key is public, it
// goes into the bundle). A debug build without it asks `npm run dev` on this computer (from the Android emulator
// 10.0.2.2); a release build without it has no server. The pages it saw are kept for when it is offline.
// The app has the pages in it (pages.lcp): it shows them at once, only their data comes from the server.
if (Platform.OS !== 'web') {
  setCmsPack(pages);
  const port = webEnv('API_PORT', 11080);
  const local = process.env.NODE_ENV === 'production' ? '' : `http://${Platform.OS === 'android' ? '10.0.2.2' : 'cms-shop.app.localhost'}:${port}`;
  const server = webEnv('API_BASE_URL', '') || local;
  if (!server) console.error('[cms-shop] no server: WEB.API_BASE_URL of the env file of the build (lupine-native --env=.env.mobile)');
  setCmsServer(server);
}

export const App = () => <CmsApp />;
