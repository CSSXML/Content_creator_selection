# Counter — AWS deployment package

English creator workspace with an Offer Studio, collaboration notebook,
Community preview, creator guides, and pricing defaults.

## Recommended: AWS Amplify Hosting, manual ZIP upload

This ZIP is ready to upload as it is. index.html is at the ZIP root.
Do not wrap its contents in another folder. No build command, Node.js server,
package installation, API key, or environment variable is required.

1. Sign in to the AWS Console and open AWS Amplify.
2. Choose Create new app.
3. Choose Deploy without Git, then Next.
4. Enter App name: counter and Branch name: production.
5. Under Method, choose Drag and drop.
6. Choose the original Counter-AWS-Deploy.zip downloaded from ChatGPT.
7. Choose Save and deploy and wait for the deployment to finish.
8. Open the HTTPS URL returned by Amplify.

To update the same app later, upload the revised ZIP to the same branch using
its manual deployment controls. A new app is not necessary.

Official AWS instructions:
https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html

## Pages to check after deployment

- /                 Product homepage
- /#analyze         Offer Studio: paste, review, price, and reply
- /#deals           Collaboration notebook
- /#community       Fictional discussion feed and local interactions
- /#library         Creator guides
- /#settings        Pricing defaults and deal backup import/export

These are hash routes. The server only needs to serve index.html; no SPA
rewrite or server-side routing configuration is needed for these page URLs.
Open the page through HTTPS for the browser clipboard and secure UUID APIs.

## Other AWS static hosting options

The web files and assets directory can also be hosted using a private S3 bucket behind
CloudFront configured for HTTPS, with index.html as the default root object.
Unzip before uploading individual files to S3; uploading the ZIP alone does
not publish the site. Amplify is the simplest path for this ready-made ZIP.

## What this release does

- Rule-based English offer extraction, editable terms, a cost-based quote
  calculator, and editable English reply templates.
- Local collaboration records, status changes, deadlines, and backup export.
- Community with 6 fictional creator profiles, 7 sample posts, sample replies,
  topic filtering, search, saved discussions, and likes.
- Visitor-created posts and replies saved only in that visitor's browser.
- Responsive layouts and a shared visual style across the homepage and tools.

## Data and access

There is no backend, user account system, shared database, or language-model
integration in this package. AWS hosting publishes the frontend; it does not
turn the community preview into a multi-user community. The sample creators,
follower counts, posts, reactions, and replies are clearly marked as fictional.

All visitor data uses browser localStorage for the current origin. Different
browsers, devices, and domains have separate workspaces. Existing records on
the ChatGPT-hosted domain do not automatically appear on a new AWS domain.
Pricing defaults exports include deals and the current offer draft, but do
not currently include Community interactions or local Community posts.

The owner-only access policy of the ChatGPT-hosted site is not part of this
ZIP. Control AWS hosting access separately if you need restricted visitors.
No real user data, credentials, access tokens, or hosting account files are
included. All nine images are included locally in assets/ as optimized WebP files. They
were AI-generated as fictional illustrative photography. All full prompts
are included in IMAGE-PROMPTS.json. The only external asset request is
Google Fonts; system fonts are
used as a fallback when the font service cannot be reached.

## Editing and local preview

Edit the HTML, CSS, and JavaScript files directly. There is no compilation step.
For a local development preview, with Python installed:

    python3 -m http.server 8080

Then open http://localhost:8080/ in your browser. Use the hosting preview,
not a file:// URL, when checking browser storage and clipboard behavior.
Recreate the ZIP from the contents of this directory with index.html at root.

## Package files

- index.html: page shell and script entry points
- style.css: responsive styling
- app.js: product pages, offer tools, collaboration records, and settings
- community.js: fictional seed content and browser-local discussion tools
- README-AWS.md: this guide
- assets/: 9 optimized image assets, used by the homepage, community, and guides
- IMAGE-PROMPTS.json: image-generation prompts and provenance
- SHA256SUMS.txt: SHA-256 digests of all web files and images

## Validation

JavaScript syntax checks and functional logic checks passed for rendering,
English offer extraction, quote math, wizard steps, community search and
filters, saved posts, likes, escaped replies, and local post creation.
The archive was checked for file integrity and entry-point references.
Browser visual QA and an actual deployment to your AWS account were not run.
