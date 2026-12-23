// Turns a fresh copy of the git-flow template into a new project. Run it once, before
// scripts/setup-repo.mjs. It only changes local files, and removes itself when done.
//
// Usage: node scripts/init-project.mjs [--repo owner/name] [--description "..."] [--version 0.1.0]

import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { currentRepo, parseRepo, rest } from "./lib/github.mjs";

const TEMPLATE = "travish/git-flow";

function starterReadme(name, description) {
	return `# ${name}

${description || "Describe the project here."}

## Development

\`\`\`bash
npm install
\`\`\`

Create branches from \`develop\` and open pull requests into \`preview\`. See the [contributing guidelines](.github/CONTRIBUTING.md) and the [release guide](docs/git-flow.md).

## License

[MIT](LICENSE)
`;
}

/** Makes the calls to local shared workflows in `text` use git-flow's at `ref`. */
export function pinCalls(text, ref) {
	return text.replace(/uses: \.\/(\.github\/workflows\/shared-[\w-]+\.yml)/g, `uses: ${TEMPLATE}/$1@${ref}`);
}

/**
 * Makes the workflows in `root` call git-flow's shared workflows at `ref`, a release or a commit,
 * and removes the local copies of what they share.
 */
export function pinWorkflows(root, ref) {
	const dir = join(root, ".github/workflows");
	for (const file of readdirSync(dir)) {
		const path = join(dir, file);
		if (file.startsWith("shared-")) {
			rmSync(path);
			continue;
		}
		const text = readFileSync(path, "utf8");
		const pinned = pinCalls(text, ref);
		if (pinned !== text) writeFileSync(path, pinned);
	}
	rmSync(join(root, ".github/scripts"), { recursive: true, force: true });
}

/** Checks on GitHub that `ref` of the template has shared workflows to call. */
export function hasSharedWorkflows(ref, file = "shared-build-release.yml") {
	try {
		return Boolean(rest("GET", `repos/${TEMPLATE}/contents/.github/workflows/${file}?ref=${ref}`));
	} catch (error) {
		if (error.status === 404 || error.status === 422) return false;
		throw error;
	}
}

/** Rewrites the template's files in `root` for the project `owner/name`. */
export function initProject(root, { owner, name, description = "", version = "0.1.0" }) {
	const slug = `${owner}/${name}`;
	const path = (file) => join(root, file);
	const readJson = (file) => JSON.parse(readFileSync(path(file), "utf8"));
	const writeJson = (file, data) => writeFileSync(path(file), `${JSON.stringify(data, null, 2)}\n`);

	if (slug.toLowerCase() === TEMPLATE) throw new Error("This is the template itself. Run this in a project created from it.");
	if (!existsSync(path("tools"))) throw new Error("The 'tools' folder is missing, so this project looks set up already.");
	// Workflow 01 finds the release branch by repository name, while release-please names it
	// after the package, so the two must be the same.
	if (!/^[a-z0-9][a-z0-9._-]*$/.test(name))
		throw new Error(`'${name}' can't be used as an npm package name. Rename the repository using lowercase letters, digits, '-', '_' and '.'.`);
	if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`'${version}' is not a version like 0.1.0.`);

	const pkg = readJson("package.json");
	pinWorkflows(root, pkg.version); // The template's own version, which is its latest release.
	pkg.name = name;
	pkg.version = version;
	if (description) pkg.description = description;
	pkg.homepage = `https://github.com/${slug}#readme`;
	pkg.bugs = { url: `https://github.com/${slug}/issues` };
	pkg.repository = { type: "git", url: `git+https://github.com/${slug}.git` };
	delete pkg.scripts.test; // It runs the template's own tests, which are removed below.
	writeJson("package.json", pkg);

	const lock = readJson("package-lock.json");
	lock.name = lock.packages[""].name = name;
	lock.version = lock.packages[""].version = version;
	writeJson("package-lock.json", lock);

	writeJson(".release-please-manifest.json", { ".": version });
	writeFileSync(path("CHANGELOG.md"), "# Changelog\n");
	writeFileSync(path("README.md"), starterReadme(name, description));

	const support = readFileSync(path(".github/SUPPORT.md"), "utf8");
	writeFileSync(path(".github/SUPPORT.md"), support.replaceAll(`github.com/${TEMPLATE}`, `github.com/${slug}`));

	rmSync(path("tools"), { recursive: true });
	rmSync(path(".github/workflows/reviewer-test.yml"));
	rmSync(path("scripts/init-project.mjs"));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
	try {
		const { values } = parseArgs({
			options: { repo: { type: "string" }, description: { type: "string" }, version: { type: "string" } },
		});
		const repo = values.repo ? parseRepo(values.repo) : currentRepo();
		const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
		const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
		if (existsSync(join(root, "tools")) && !hasSharedWorkflows(version))
			throw new Error(`Release ${version} of ${TEMPLATE} has no shared workflows to call. Publish the template's next release, then create the project again.`);
		initProject(root, { ...repo, description: values.description, version: values.version });
		console.log(`Files are ready for ${repo.owner}/${repo.name}. Review them, commit, push 'main', then run: node scripts/setup-repo.mjs`);
	} catch (error) {
		console.error(error.message);
		process.exit(1);
	}
}
