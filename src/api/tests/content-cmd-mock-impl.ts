import { vi } from "vitest";

/** Mutable state + spies shared by the page and post command specs. */
export const contentCmdMocks = {
	resolveApiCredentials: vi.fn(),
	clientOptions: [] as unknown[],
	log: vi.fn(),
	error: vi.fn(),
	confirm: vi.fn(),
	input: vi.fn(),
	listPages: vi.fn(),
	getPage: vi.fn(),
	getStoreCountry: vi.fn(),
	createPage: vi.fn(),
	updatePage: vi.fn(),
	deletePage: vi.fn(),
	getBlogId: vi.fn(),
	listPosts: vi.fn(),
	getPost: vi.fn(),
	createPost: vi.fn(),
	updatePost: vi.fn(),
	publishPost: vi.fn(),
	unpublishPost: vi.fn(),
	deletePost: vi.fn(),
};
