import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const origin = 'https://deploylane.online';
const arrow = '<svg aria-hidden="true" class="icon i-arrow"><use href="#i-arrow"></use></svg>';
const guides = {
  docs: {
    title: 'Deployment guide',
    description: 'Connect GitHub, review build settings and check your first DeployLane release.',
    body: `<h2 id="start">How do I start?</h2>
      <p>Sign in, open Projects and choose Import repository. Connect GitHub and select a repository you can access, or use Upload files. Review the production branch and project root before submitting.</p>
      <h2 id="build">Which commands should I use?</h2>
      <p>Check the detected framework against your project. For example, a Vite app with a package-lock.json and a build script can use <code>npm ci</code> then <code>npm run build</code>. The usual output folder is <code>dist</code>. For a custom Dockerfile, check its location and the port your server actually listens on.</p>
      <h2>Where do secrets go?</h2>
      <p>Open Environment, select the target environment and add the key and value. Keep credentials out of client code, commits and build output. Redeploy after changing runtime configuration.</p>
      <h2 id="deploy">How do I check a release?</h2>
      <p>Open Deployments and select the latest build. Check the revision and read the logs for the first failed step. <a href="/troubleshooting">Troubleshoot a release</a>.</p>
      <h2 id="live">Where is my live URL?</h2>
      <p>Open the deployment URL after the health check passes. To undo a release, open a previous successful deployment and review the rollback action.</p>
      <h2 id="push">What happens on a push?</h2>
      <p>For a repository with a remote named origin and a production branch named main, push committed changes with <code>git push origin main</code>.</p></h2>
      <p>For automatic deployments, enable the option for the intended branch and configure a signed GitHub webhook. Check the delivery in GitHub and follow the deployment timeline. A successful build is separate from a passing health check.</p>
      <p><a href="https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/viewing-webhook-deliveries">GitHub webhook deliveries</a> · <a href="https://docs.docker.com/reference/dockerfile/">Dockerfile reference</a></p>`
  },
  troubleshooting: {
    title: 'Deployment troubleshooting',
    description: 'Diagnose failed builds, missing logs, unhealthy containers and domain routing errors in DeployLane.',
    body: `<h2>Why did the build fail?</h2>
      <p>Open the failed deployment and find the first failing timeline step. In Logs, clear filters and look for the first error before the exit code. If dependency installation failed, compare the lockfile and package manifest. For a Docker build, check COPY paths against the build context.</p>
      <h2>Why are there no logs?</h2>
      <p>A connected stream can be idle. Check the deployment number, source and level filters. If saved logs are unavailable, use the timeline, commit and failure details. Treat AI suggestions as leads to check against the evidence.</p>
      <h2>Why is the container unhealthy?</h2>
      <p>Check the start command, environment, configured port and health path. A web server bound only to localhost inside its container cannot accept connections from the proxy. For example, listen on <code>0.0.0.0</code> at the configured port.</p>
      <h2>Why does my URL return 404?</h2>
      <p>Use the exact deployment hostname. A shared proxy may route by host, so the server IP alone can return 404. Compare the assigned URL with the custom domain. For a pending domain, publish the exact TXT name and value in Settings, then retry verification. Check the traffic DNS records and proxy separately.</p>`
  },
  about: {
    title: 'About DeployLane',
    description: 'Meet DeployLane, a workspace for turning GitHub repositories and uploaded code into running applications.',
    body: `<div class="story">
      <div><span class="tag">About DeployLane</span>
        <h1>From your repo<br>to a <em>live app.</em></h1>
        <p>DeployLane turns a GitHub repository or an upload into a running app. Follow the build, open the live URL and see exactly which version is online.</p>
        <div class="story-links">
          <button class="btn fill metal-fill" data-route="deploy"><canvas aria-hidden="true"></canvas>Start Deploying ${arrow}</button>
          <a href="/#features">Try the demo ${arrow}</a>
        </div>
      </div>
      <div class="story-art hero-stage"><img src="/landing/lane/connect.webp" srcset="/landing/lane/connect-480.webp 480w, /landing/lane/connect.webp 800w" sizes="(max-width:900px) 320px, 32vw" alt="" width="800" height="800" fetchpriority="high"></div>
    </div>
    <section class="showcase" aria-labelledby="why">
      <div class="manifest">
        <h2 id="why">Why we built <em>DeployLane.</em></h2>
        <p>Sharing a project should be as simple as sending a link. We built DeployLane so developers can ship a first version, find a broken build and get back to a working release in one workspace.</p>
      </div>
      <div class="chapters">
        <a href="/docs#start"><img src="/landing/lane/build-480.webp" width="80" height="80" alt="">
          <h3>Docker builds</h3><p>Choose your source, check the build command and watch the logs as Docker builds your app.</p>
          <span>Read the guide ${arrow}</span></a>
        <a href="/#features"><img src="/landing/lane/live-480.webp" width="80" height="80" alt="">
          <h3>Live deployments</h3><p>See which projects are live, which are building and which commit shipped with each release.</p>
          <span>Explore the dashboard ${arrow}</span></a>
        <a href="/troubleshooting"><img src="/landing/lane/deploy-480.webp" width="80" height="80" alt="">
          <h3>Release history</h3><p>Trace a failed deployment to the step that broke and review earlier releases before rolling back.</p>
          <span>Troubleshoot a release ${arrow}</span></a>
      </div>
      <div class="story-source">
        <a href="https://github.com/Jatinnn-ui/DeployLane"><svg class="icon" aria-hidden="true"><use href="#i-gh"></use></svg>View on GitHub ${arrow}</a>
      </div>
    </section>`
  },
  privacy: {
    title: 'Privacy',
    description: 'How DeployLane uses account information, project data and deployment logs.',
    body: `<h2>Account and sign-in</h2><p>DeployLane uses profile information from Google or GitHub to identify your account. Session cookies keep you signed in. Your theme preference is saved in your browser.</p>
      <h2>Projects and builds</h2><p>DeployLane processes connected repository content, uploaded code, configuration and environment variables to build and run projects. Project names, revisions and build output can appear in workspace activity and logs. Keep credentials out of logs and public files.</p>
      <h2>Public URLs and support</h2><p>Anyone with a public deployment URL may be able to access the content your app serves. The updates form opens your email app. Review the message before sending it.</p>
      <h2>Data requests</h2><p>For access, correction or deletion requests, email <a href="mailto:contact.deploylane@gmail.com">contact.deploylane@gmail.com</a> from your account address. Never send passwords or tokens.</p>`
  },
  terms: {
    title: 'Service information',
    description: 'What to check before publishing a project with DeployLane.',
    body: `<h2>Code and permissions</h2><p>Only publish code and assets you have permission to deploy. Review the selected branch, build commands and environment before starting a deployment.</p>
    <h2>Public access</h2><p>Check your public URL for unintended access to files or private information. Keep a separate backup of your source code and data.</p>
    <h2>Beta availability</h2><p>See <a href="/pricing">plans and availability</a> or read about <a href="/privacy">privacy</a>.</p>`
  },
  pricing: {
    title: 'Pricing',
    description: 'Compare the free beta with planned Pro and Team options for DeployLane.',
    body: `<div class="plans-heading"><span class="tag">Pricing</span>
    <h1>Start free. <em>Ship today.</em></h1><p>Deploy up to four projects during the beta. Pro and Team are in development.</p></div>
    <!-- plan cards -->
    <table class="compare"><caption>Compare plans</caption>
    <thead><tr><th scope="col">Plan</th><th scope="col">Free</th><th scope="col">Pro</th><th scope="col">Team</th></tr></thead>
    <tbody><tr><th scope="row">Availability</th><td>Now</td><td>Planned</td><td>Planned</td></tr>
    <tr><th scope="row">Projects</th><td>4</td><td>Higher limit</td><td>Higher limit</td></tr>
    <tr><th scope="row">Built for</th><td>Personal apps</td><td>Frequent releases</td><td>Shared reviews</td></tr>
    <tr><th scope="row">Price</th><td>$0</td><td>To be announced</td><td>To be announced</td></tr></tbody></table>
    <section class="manifest"><h2>Which plan can I use today?</h2><p>Free is the only plan open for signup. Pro and Team features are previews. Prices and launch dates have yet to be announced.</p></section>
    <div class="faq-list">
    <details><summary>How do I start on Free?</summary><p>Sign in with Google or GitHub and choose a repository or upload your files. See the <a href="/docs">deployment guide</a>.</p></details>
    <details><summary>Where can I check a failed build?</summary><p>Open the deployment logs and look for the first error. See <a href="/troubleshooting">common build issues</a>.</p></details>
    <details><summary>Can I use my own domain?</summary><p>Project settings include DNS verification. Routing and HTTPS need separate configuration. <a href="/docs">Read the guide</a> or contact us before switching traffic.</p></details>
    </div>`
  }
};
export const publicSlugs = Object.keys(guides);

export function publishPages(dir: string) {
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  renderPages(html, (file, content) => writeFileSync(join(dir, file), content));
}

export function renderPages(source: string, save: (file: string, html: string) => void) {
  const root = source.indexOf('<div id="root">');
  const end = source.indexOf('</noscript>', root);
  if (root < 0 || end < 0) throw Error('Unexpected landing document');
  const shell = source.slice(0, root)
    .replace(/<title>[^]*?<\/title>/, '')
    .replace(/<meta\s+(?:name="(?:robots|description|keywords|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/g, '')
    .replace(/<link rel="canonical"[^>]*>/, '')
    .replace(/<script type="application\/ld\+json">[^]*?<\/script>/g, '');
  const footer = '</body></html>';
  const app = shell.replace('</head>', '<title>DeployLane</title><meta name="robots" content="noindex,nofollow"></head>') + '<div id="root"></div>' + footer;
  save('app.html', app);
  save('404.html', app.replace('<title>DeployLane', '<title>Page not found — DeployLane'));
  const questions = [...source.matchAll(/<details><summary>(.*?)<\/summary><p>(.*?)<\/p><\/details>/g)]
    .map(([,name,text]) => ({ '@type':'Question', name, acceptedAnswer:{ '@type':'Answer', text } }));
  if (!questions.length) throw Error('Missing homepage questions');
  const faq = JSON.stringify({'@context':'https://schema.org','@type':'FAQPage',mainEntity:questions});
  save('index.html', source.replace('<template id="landing-page">','').replace('</template>', '')
    .replace(/<noscript>[^]*?<\/noscript>/, '')
    .replace('</head>', '<script type="application/ld+json">'+faq+'</script></head>'));
  // Use the same navigation, icon library, plan cards and footer on every public route.
  const fragment = (start: string, stop: string) => {
    const from = source.indexOf(start, root);
    const to = source.indexOf(stop, from);
    if (from < 0 || to < 0) throw Error('Missing landing section ' + start);
    return source.slice(from, to);
  };
  const links = (html: string) => html
    .replaceAll('href="#top"', 'href="/"')
    .replaceAll('href="#pricing"', 'href="/pricing"')
    .replace(/href="#(how|features|faq|infrastructure)"/g, 'href="/#$1"');
  const header = links(fragment('<svg class="library"', '<main id="content">'));
  const bottom = links(fragment('<footer class="vfoot">', '<div id="toast"'))
    .replace('href="/" class="signature', 'href="#top" class="signature');
  const plans = fragment('<div class="pricing-grid">', '<p class="pricing-note">')
    .replace(/<article class="pricing-plan[^"]*">[^]*?<h3>(Free|Pro|Team)<\/h3>/g,
      (markup, plan: string) => markup.replace('<article ', '<article id="' + plan.toLowerCase() + '" '))
    .replace(/<button class="([^"]*pricing-action)" data-route="(pro|team)">[^]*?<\/button>/g,
      (_, classes: string, tier: string) => {
        const name = tier === 'pro' ? 'Pro' : 'Team';
        return `<a class="${classes}" href="mailto:contact.deploylane@gmail.com?subject=DeployLane%20${name}">Ask about ${name} ${arrow}</a>`;
      });
  for (const [slug, page] of Object.entries(guides)) {
    const url = origin+'/'+slug;
    const title = slug === 'about' ? page.title : page.title+' — DeployLane';
    const custom = slug === 'pricing' || slug === 'about';
    const article = slug === 'docs' || slug === 'troubleshooting';
    const schema = JSON.stringify({'@context':'https://schema.org','@type':article?'TechArticle':slug==='about'?'AboutPage':'WebPage',headline:page.title,description:page.description,url});
    const metadata = `<link rel="preload" href="/landing/lane/inter.woff2" as="font" type="font/woff2" crossorigin><title>${title}</title><link rel="canonical" href="${url}">
      <meta name="description" content="${page.description}">
      <meta property="og:type" content="${article?'article':'website'}"><meta property="og:site_name" content="DeployLane">
      <meta property="og:url" content="${url}"><meta property="og:title" content="${title}">
      <meta property="og:description" content="${page.description}"><meta property="og:image" content="${origin}/brand/deploylane-logo.png">
      <meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}">
      <meta name="twitter:description" content="${page.description}"><meta name="twitter:image" content="${origin}/brand/deploylane-logo.png">
      <script type="application/ld+json">${schema}</script>`;
    const head = shell;
    const content = custom ? page.body : `<div class="guide"><span class="tag">DeployLane</span><h1>${page.title}</h1><p>${page.description}</p>${page.body}<p><a href="/#faq">Frequently asked questions</a></p></div>`;
    const entry = source.slice(end).match(/<script type="module"[^>]*src="[^"]*entry.ts"[^>]*><\/script>/)?.[0] ?? '';
    save(slug+'.html', head.replace('</head>', metadata+'</head>')+`<div id="root"><div class="lane-site subsite" id="top" data-theme="dark">
      ${header}
      <main id="content" class="shell">${content.replace('<!-- plan cards -->', plans)}</main>
      ${bottom}<div id="toast" role="status"></div></div></div>
      <script>document.querySelector('.subsite').dataset.theme=document.documentElement.dataset.theme || 'dark'</script>`+entry+footer);
  }
  save('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    ['',...Object.keys(guides)].map(p=>'  <url><loc>'+origin+'/'+p+'</loc></url>').join('\n')+'\n</urlset>\n');
}
