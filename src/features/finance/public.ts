// Public contracts, validators, and pure read/toggle helpers safe for DB bridges and aggregators.
export {
  createEmptyFinanceProfile,
  validateFinanceProfileRecord,
  validateFinanceCommitmentRecord,
  validateFinanceTransactionRecord,
  validateFinanceVaultRecord,
  validateFinanceWishlistRecord,
} from './financeModel';
export type {
  FinanceProfile,
  FinanceCommitment,
  FinanceTransaction,
  FinanceTransactionSourceType,
  FinancePaymentMethod,
  FinanceVault,
  FinanceWishlistItem,
} from './financeModel';
export { getCycleInfo, getCommitmentDueDateInCycle, computeCycleSnapshot } from './financeEngine';
export type { CycleSnapshot } from './financeEngine';
export {
  getDueFinanceCommitmentsForDate,
  toggleCommitmentPaid as toggleFinanceCommitmentPaidForCycle,
  depositToVault,
} from './financeRepository';
export type { DueFinanceCommitment } from './financeRepository';
