/** The merge settings every project has. */
export const SETTINGS = {
	allow_merge_commit: true,
	allow_squash_merge: false,
	allow_rebase_merge: false,
	// Keeps the changelog, which is the release PR's body, in the merge commit.
	merge_commit_title: "PR_TITLE",
	merge_commit_message: "PR_BODY",
	// `preview` is the head branch of some PRs into `main`, so GitHub must not delete it.
	delete_branch_on_merge: false,
	// Only people merge. The reviewers can approve, and nothing may act on that.
	allow_auto_merge: false,
};

/** The settings that `repo`, as the REST API returns it, needs changed. */
export const planSettings = (repo) => Object.fromEntries(Object.entries(SETTINGS).filter(([key, value]) => repo[key] !== value));
