const CommitsConfiguration = {
    // Start with the industry standard rules
    extends: ['@commitlint/config-conventional'],

    // Override specific rules to fit your "expanded" style
    rules: {
        // Rule: 'type-enum' must be one of these...
        'type-enum': [
            2, // Level 2 = Error if violated
            'always',
            [
                'feat',     // Standard: Minor release
                'fix',      // Standard: Patch release
                'docs',     // Standard: No release
                'style',    // Standard: No release
                'refactor', // Standard: No release
                'test',     // Standard: No release
                'chore',    // Standard: No release

                // YOUR CUSTOM EXPANSIONS HERE:
                'perf',     // Example: Performance improvements
                'build',    // Example: Build system changes
                'ci',       // Example: CI/CD pipeline changes
                'db',       // Example: Database migrations
                'init',     // Example: Initial commit
                'revert',   // Example: Reverting changes
            ],
        ],
    },
};

export default CommitsConfiguration;
