// Pure storage contracts: safe for backup/database code without importing the UI.
export { validateRecipeRecord } from './recipes/recipeModel';
export type { Recipe } from './recipes/recipeModel';
export { validateInventoryRecord } from './inventory/inventoryModel';
export type { InventoryItem } from './inventory/inventoryModel';
export { validateHouseholdItemRecord } from './inventory/householdItemModel';
export type { HouseholdItem } from './inventory/householdItemModel';
export {
  validateShoppingRecord,
  validateStockReceiptRecord,
  summarizeShoppingBudget,
} from './shopping/shoppingModel';
export type { ShoppingItem, StockReceipt } from './shopping/shoppingModel';
export { validateShareGrantRecord } from './sharing/shareModel';
export type { ShareGrant } from './sharing/shareModel';
export { isShoppingTask, isMaintenanceTask, isHomeTaskDone } from './homeTasks';

export { listNutritionRecipes } from './recipes/recipeRepository';
