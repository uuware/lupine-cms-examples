import { ApiRouter, IApiBase, StaticServer } from 'lupine.api';
import { cmsSeoRoutes } from 'lupine.cms/api';
import { Api } from './api';

// /api: the API (the CMS, the admin); /sitemap.xml, /rss.xml and /robots.txt for search engines; everything else is the
// web files and the pages rendered on the server.
export class RootApi implements IApiBase {
  protected router = new ApiRouter();

  constructor() {
    this.router.use('/api', new Api().getRouter());
    cmsSeoRoutes(this.router);

    const staticServer = new StaticServer();
    this.router.use('*', staticServer.processRequest.bind(staticServer));
  }

  public getRouter(): ApiRouter {
    return this.router;
  }
}
