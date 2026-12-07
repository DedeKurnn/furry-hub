// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		interface Platform {
			env: {
				FURRY_BUCKET: R2Bucket;
				FURRY_MEDIA: ImagesBinding;
				DISCORD_WEBHOOK_URL?: string;
				DISCORD_THREAD_TAG_IDS?: string;
				HIDE_IMPORTED_FUR?: string;
			};
			ctx: ExecutionContext;
			caches: CacheStorage & { default: Cache };
			cf?: IncomingRequestCfProperties;
		}

		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
	}
}

export {};
