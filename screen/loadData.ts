// The stock screen's loader. The three reads and the four setters belong to the screen; keep their names and order.
import { figureRows, withoutEmptyParts } from '../utils/screenRows.ts';

export async function loadData(dataService: any, setItems: (v: any) => void, setAllOrders: (v: any) => void, setSuppliers: (v: any) => void, setLoading: (v: boolean) => void): Promise<void> {
  const [invData, orderData, suppData] = await Promise.all([
    dataService.getInventory(),
    dataService.getOrders(),
    dataService.getSuppliers()
  ]);
  setItems(figureRows(invData));
  setAllOrders(withoutEmptyParts(orderData));
  setSuppliers(suppData);
  setLoading(false);
}
