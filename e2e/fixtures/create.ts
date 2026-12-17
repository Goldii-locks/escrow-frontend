/**
 * Fixture for #1127 — create a job through the factory.
 *
 * No backend API is needed for this flow: the wallet mock intercepts build-tx
 * and submit. The spec fills the freelancer, arbiter, token and two milestone
 * amounts, submits, and asserts on build-tx args + the success screen.
 */

export const CREATE_FREELANCER = "GFREELANCERCREATE12345678901234567890123456789012";
export const CREATE_ARBITER = "GARBITERCREATE123456789012345678901234567890123456";
export const CREATE_TOKEN = "CDUMMY000000000000000000000000000000000000000000000000000000000001";
export const CREATE_MILESTONE_1 = "1000";
export const CREATE_MILESTONE_2 = "2000";
