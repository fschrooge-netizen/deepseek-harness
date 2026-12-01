
// credential-registry.mjs
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Minimal credential reference schema
// credentialId: unique identifier for the credential reference
// name: human-readable name (e.g., "OpenAI API Key")
// type: e.g., "API_KEY", "DATABASE_PASSWORD", "BEARER_TOKEN"
// source: path to the original file or environment variable name (e.g., "D:\local-auth\open-ai-api-key.md", "N8N_API_KEY")
// provider: e.g., "openai", "supabase", "n8n"
// environment: e.g., "production", "development", "local"
// status: "pending", "active", "expired", "unknown", "conflict"
// lastValidated: timestamp of last validation attempt
// validationMessage: details of last validation
// rawValueHash: SHA256 hash of the raw credential value (for deduplication, NEVER store raw value)
// originalPath: original path to credential if applicable

class CredentialRegistry {
    constructor() {
        this.credentials = new Map(); // Stores credential references by credentialId
    }

    // Generates a stable ID for a credential based on its core properties
    _generateCredentialId(name, type, provider, environment) {
        return createHash('sha256').update(`${name}-${type}-${provider}-${environment}`).digest('hex');
    }

    async addCredential(options) {
        const {name, type, source, provider, environment, rawValue, originalPath = null} = options;

        if (!name || !type || !source || !provider || !environment) {
            throw new Error('Missing required credential properties.');
        }

        const credentialId = this._generateCredentialId(name, type, provider, environment);
        let rawValueHash = null;

        if (rawValue) {
            rawValueHash = createHash('sha256').update(rawValue).digest('hex');
        } else if (source.startsWith('env:')) {
            // For environment variables, we can only hash if the value is provided at runtime for comparison
            // Otherwise, we cannot access it here without exposing it.
            // This is a placeholder for a secure way to reference environment variables without direct access.
            console.warn(`Cannot hash environment variable source: ${source}. Manual verification needed.`);
        } else {
            try {
                // Attempt to read from file if source is a path, but only for hashing
                const content = await readFile(source, 'utf8');
                rawValueHash = createHash('sha256').update(content).digest('hex');
            } catch (error) {
                console.warn(`Could not read source file ${source} for hashing: ${error.message}`);
                // Proceed without rawValueHash if file cannot be read
            }
        }

        const existing = this.credentials.get(credentialId);
        if (existing) {
            if (existing.rawValueHash && rawValueHash && existing.rawValueHash !== rawValueHash) {
                // Conflict: same logical credential but different value
                existing.status = 'conflict';
                existing.validationMessage = 'Conflicting raw values detected.';
                this.credentials.set(credentialId, existing);
                return existing;
            }
            // Duplicate: same logical credential and same value, or one without hash
            return existing;
        }

        const newCredential = {
            credentialId,
            name,
            type,
            source,
            provider,
            environment,
            status: 'pending',
            lastValidated: null,
            validationMessage: 'Not yet validated.',
            rawValueHash,
            originalPath,
        };
        this.credentials.set(credentialId, newCredential);
        return newCredential;
    }

    getCredential(credentialId) {
        return this.credentials.get(credentialId);
    }

    listCredentials() {
        return Array.from(this.credentials.values());
    }

    // Placeholder for actual service connection validation
    async validateCredential(credentialId) {
        const credential = this.getCredential(credentialId);
        if (!credential) {
            throw new Error(`Credential with ID ${credentialId} not found.`);
        }

        // Simulate external service connection check
        // In a real scenario, this would involve using the actual credential
        // from its source (e.g., environment variable) to make a test API call.
        // The actual secret MUST NOT be exposed here.
        console.log(`Attempting to validate credential: ${credential.name} (${credential.provider})`);

        // This is a placeholder. Real validation logic would go here.
        // It would attempt to use the credential (e.g., make a test API call)
        // without exposing the actual credential value in logs or outputs.
        // For now, we'll simulate success for simplicity.

        credential.lastValidated = new Date().toISOString();
        if (Math.random() > 0.1) { // 90% chance of success for simulation
            credential.status = 'active';
            credential.validationMessage = 'Successfully validated.';
        } else {
            credential.status = 'expired';
            credential.validationMessage = 'Validation failed or expired.';
        }
        this.credentials.set(credentialId, credential);
        return credential;
    }

    // Identifies potential duplicates based on name, type, provider, environment but different rawValueHash
    findPotentialConflicts() {
        const conflicts = [];
        const seen = new Map(); // Map: `${name}-${type}-${provider}-${environment}` -> [credentialId1, credentialId2, ...]

        for (const cred of this.credentials.values()) {
            const key = `${cred.name}-${cred.type}-${cred.provider}-${cred.environment}`;
            if (!seen.has(key)) {
                seen.set(key, []);
            }
            seen.get(key).push(cred.credentialId);
        }

        for (const [key, ids] of seen.entries()) {
            if (ids.length > 1) {
                const differingValues = new Set();
                const conflictGroup = [];
                for (const id of ids) {
                    const cred = this.credentials.get(id);
                    if (cred.rawValueHash) {
                        differingValues.add(cred.rawValueHash);
                    }
                    conflictGroup.push(cred);
                }
                if (differingValues.size > 1) {
                    conflicts.push({key, conflictingCredentials: conflictGroup});
                }
            }
        }
        return conflicts;
    }
}

export const credentialRegistry = new CredentialRegistry();
