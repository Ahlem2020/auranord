import { formatMoney } from "../../../lib/catalog";
import { database, getStoreSettings } from "../../../lib/store-db";
import { AdminOrderTracker } from "../../components/admin-order-tracker";
export const dynamic="force-dynamic";
type Order={id:string;customer_name:string;customer_email:string;status:string;checkout_channel:string;total:number;items_json:string;shipping_json:string;tracking_carrier:string|null;tracking_number:string|null;created_at:string};

const quantityOf=(itemsJson:string)=>{try{return(JSON.parse(itemsJson)as{qty:number}[]).reduce((sum,item)=>sum+Number(item.qty||0),0)}catch{return 0}};
type Shipping={deliveryMethod?:string;subtotal?:number;discount?:number;delivery?:number;promo?:string};
const shippingOf=(shippingJson:string):Shipping=>{try{return JSON.parse(shippingJson) as Shipping}catch{return{}}};

export default async function OrdersPage(){
  const db=await database();
  const[result,settings]=await Promise.all([db.prepare("SELECT id,customer_name,customer_email,status,checkout_channel,total,items_json,shipping_json,tracking_carrier,tracking_number,created_at FROM orders ORDER BY created_at DESC LIMIT 200").all(),getStoreSettings()]);
  const orders=result.results as unknown as Order[];
  const awaiting=orders.filter(order=>order.status==="confirmed"||order.status==="packed").length;

  return <>
    <header className="admin-page-head compact"><div><p className="overline">Fulfilment</p><h1>Orders</h1><p>Open an order to advance its status, attach a parcel number and tell the customer.</p></div></header>
    <section className="admin-panel">
      <div className="panel-head"><div><p className="overline">Order register</p><h2>All orders</h2></div><span>{awaiting} awaiting dispatch · {orders.length} records</span></div>
      <div className="admin-data-table">
        <div className="admin-data-row admin-data-head order-columns"><span>Order</span><span>Customer</span><span>Items</span><span>Channel</span><span>Status</span><span>Tracking</span><span>Total</span></div>
        {orders.map(order=>{const shipping=shippingOf(order.shipping_json);const money=(value:number|undefined)=>formatMoney(Number(value||0),settings);return <AdminOrderTracker key={order.id} order={{
          id:order.id,
          customerName:order.customer_name,
          customerEmail:order.customer_email,
          status:order.status,
          channel:order.checkout_channel,
          quantity:quantityOf(order.items_json),
          totalLabel:formatMoney(order.total,settings),
          placedLabel:new Date(order.created_at).toLocaleString("en-GB"),
          carrier:order.tracking_carrier||"",
          trackingNumber:order.tracking_number||"",
          deliveryMethod:String(shipping.deliveryMethod||""),
          subtotalLabel:money(shipping.subtotal),
          discountLabel:Number(shipping.discount||0)>0?money(shipping.discount):"",
          deliveryLabel:Number(shipping.delivery||0)>0?money(shipping.delivery):"Free",
          promoCode:String(shipping.promo||""),
        }}/>})}
      </div>
      {orders.length===0&&<p className="admin-footnote">No orders yet.</p>}
    </section>
  </>;
}
