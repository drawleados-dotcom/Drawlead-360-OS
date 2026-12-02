import { Prisma } from '@prisma/client';
import { FOOD_BEVERAGE_CATALOG } from '../food-beverage/food-beverage-catalog';
import { parseSnapshot } from '../consulting/os-runtime';
import { RecordSchema, searchTextFor, validateData } from '../consulting/os-schema';

const DAY = 86_400_000;
const PRODUCTS: Record<string, string[]> = {
  baker: ['Sourdough Loaf', 'Masala Bun', 'Ragi Cookies', 'Butter Croissant', 'Banana Bread'],
  'beverage-distributor': ['Filter Coffee Concentrate', 'Tender Coconut Water', 'Mango Juice Case', 'Sparkling Water Case', 'Masala Chai Mix'],
  'beverage-service': ['Filter Coffee Service', 'Masala Chai Urn', 'Fresh Lime Cooler', 'Badam Milk Service', 'Herbal Tea Service'],
  caterer: ['Breakfast Tiffin Tray', 'Vegetarian Lunch Buffet', 'Millet Snack Box', 'Filter Coffee Dispenser', 'Seasonal Fruit Platter'],
  chocolatier: ['Dark Chocolate Truffles', 'Cardamom Milk Chocolate', 'Cocoa Nib Bar', 'Almond Praline Box', 'Orange Ganache'],
  confectionery: ['Mysore Pak Box', 'Motichoor Ladoo', 'Coconut Burfi', 'Kaju Katli Box', 'Jaggery Sesame Bites'],
  'food-service': ['South Indian Meal', 'Vegetarian Lunch Bowl', 'Millet Breakfast Set', 'Fresh Juice Combo', 'Evening Tiffin'],
  restaurant: ['Masala Dosa', 'Mini Tiffin', 'South Indian Meals', 'Paneer Pepper Fry', 'Filter Coffee'],
  'tea-merchant': ['Nilgiri Black Tea', 'Assam Breakfast Tea', 'Masala Chai Blend', 'Green Tea Leaves', 'Herbal Infusion'],
  'wine-merchant-wine': ['Estate Red Wine 2022', 'Chilled White Wine 2024', 'Sparkling Rosé', 'Reserve Cabernet 2021', 'Dessert Wine 2023'],
  other: ['Millet Energy Bites', 'Roasted Seed Mix', 'Seasonal Fruit Preserve', 'Spiced Cashew Pack', 'Traditional Snack Box'],
};
const CUSTOMERS = [
  ['CUS-001', 'Anika Demo', 'anika.customer001@example.invalid', '+91 55510 00001'],
  ['CUS-002', 'Bharat Sample', 'bharat.customer002@example.invalid', '+91 55510 00002'],
  ['CUS-003', 'Charu Fiction', 'charu.customer003@example.invalid', '+91 55510 00003'],
  ['CUS-004', 'Deepak Example', 'deepak.customer004@example.invalid', '+91 55510 00004'],
  ['CUS-005', 'Esha Placeholder', 'esha.customer005@example.invalid', '+91 55510 00005'],
] as const;
const SUPPLIERS = [
  ['SUP-001', 'Chennai Harvest Demo', 'Meena Sample', 'supplier001@example.invalid', '+91 55511 00001'],
  ['SUP-002', 'Coastal Pantry Sample', 'Arun Demo', 'supplier002@example.invalid', '+91 55511 00002'],
  ['SUP-003', 'Green Basket Fiction', 'Tara Example', 'supplier003@example.invalid', '+91 55511 00003'],
] as const;
const STAFF = [
  ['STF-001', 'Kavi Demo', 'Kitchen Lead', 'Preparation and daily kitchen handover', 'Production', 'On shift'],
  ['STF-002', 'Lina Sample', 'Store Assistant', 'Stock counts, expiry checks and receiving', 'Inventory', 'Available'],
  ['STF-003', 'Mohan Fiction', 'Food Safety Lead', 'Hygiene checks and corrective follow-ups', 'Quality', 'Available'],
] as const;
type Tx = Prisma.TransactionClient;
type Row = { title: string; status: string; data: Record<string, unknown>; due?: number };
const date = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const domain = (key: string) => key.split('.').slice(1).join('.');
const keys = FOOD_BEVERAGE_CATALOG.map((m) => m.key);

/** Delete only seeded demo rows. Called by the guarded reset script for a verified demo tenant. */
export async function resetFoodBeverageDemoRecords(tx: Tx, businessId: string): Promise<number> {
  const result = await tx.csRecord.deleteMany({ where: { businessId, moduleKey: { in: keys }, title: { startsWith: '[DEMO]' } } });
  return result.count;
}

/** Additive, idempotent sample set for one dedicated Food & Beverage demo business. */
export async function fillFoodBeverageSample(prisma: Tx, p: { businessId: string; ownerUserId: string; industryKey: string }, forceDemo = false): Promise<void> {
  const cfg = await prisma.osConfiguration.findUnique({ where: { industryKey: p.industryKey }, select: { id: true, publishedVersion: true } });
  if (!cfg?.publishedVersion) return;
  const version = await prisma.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } }, select: { items: true } });
  const ops = (version ? parseSnapshot(version.items) : []).filter((o) => keys.includes(o.key) && o.kind === 'RECORDS' && o.visible && o.schema);
  if (!ops.length) return;

  const sub = domain(p.industryKey);
  const goods = PRODUCTS[sub] ?? PRODUCTS.other;
  const rows: Record<string, Row[]> = {};
  const add = (key: string, title: string, status: string, data: Record<string, unknown>, due?: number) => (rows[key] ??= []).push({ title: `[DEMO] ${title}`, status, data, due });

  for (let i=0; i<goods.length; i++) {
    const code=`PRD-${String(i+1).padStart(3,'0')}`, name=goods[i];
    add('fb-products', `${code} · ${name}`, i===4?'INACTIVE':'ACTIVE', { product_code:code, category:[sub.replace(/-/g,' '),'Prepared food','Beverage','Menu item','Seasonal special'][i], unit:i===4?'pack':'each', description:`Fictional ${name.toLowerCase()} sample for the ${sub.replace(/-/g,' ')} demo workspace.`, recipe_details:`Sample preparation notes for ${name}; adjust quantities to the batch size.`, ingredients:['Flour / base ingredient','Seasonal produce','Spices / flavouring'][i%3], allergens:i%2?'Contains dairy; verify supplier label':'See ingredient label; sample data only', price:95+i*35 });
  }
  for (let i=0; i<CUSTOMERS.length; i++) {
    const [code,name,emailAddr,tel]=CUSTOMERS[i];
    add('fb-customers-orders', `${code} · ${name}`, 'ACTIVE', { record_type:'Customer', reference_code:code, customer_code:code, customer_name:name, email:emailAddr, phone:tel, channel:'Walk-in', order_history:`[DEMO] Order history: ORD-${String(i+1).padStart(3,'0')}` });
  }
  const orderStates=['CONFIRMED','PREPARING','READY','COMPLETED','CANCELLED'];
  for (let i=0; i<5; i++) {
    const [code,name]=CUSTOMERS[i]; const productIndex=i%goods.length;
    add('fb-customers-orders', `ORD-${String(i+1).padStart(3,'0')} · ${name}`, orderStates[i], { record_type:'Order', reference_code:`ORD-${String(i+1).padStart(3,'0')}`, customer_code:code, customer_name:name, email:CUSTOMERS[i][2], phone:CUSTOMERS[i][3], channel:['Website','Phone','Walk-in','Delivery','Catering'][i], order_date:date(-i), product_codes:`PRD-${String(productIndex+1).padStart(3,'0')}`, order_details:`${goods[productIndex]} × ${i+1}; linked to ${code} and the matching inventory item.`, quantity:i+1, order_total:(95+productIndex*35)*(i+1), order_history:`[DEMO] ${orderStates[i].toLowerCase()} sample order.` }, -i);
  }
  for (let i=0;i<3;i++) {
    const [id,name,contact,emailAddr,tel]=SUPPLIERS[i];
    add('fb-procurement', `${id} · ${name}`, 'ACTIVE', { record_type:'Supplier', reference_code:id, supplier_name:name, contact_name:contact, email:emailAddr, phone:tel, notes:'[DEMO] Fictional supplier contact; no real person or business.' });
  }
  for (let i=0;i<3;i++) {
    const [supplierId,supplierName]=SUPPLIERS[i];
    add('fb-procurement', `${['REQ-001','PO-002','RCV-003'][i]} · ${supplierName}`, ['REQUESTED','ORDERED','RECEIVED'][i], { record_type:['Purchase request','Purchase record','Purchase record'][i], reference_code:['REQ-001','PO-002','RCV-003'][i], supplier_code:supplierId, supplier_name:supplierName, material:['Bread flour','Fresh produce','Tea and spice blend'][i], quantity:20+i*5, unit:['kg','crate','pack'][i], request_date:date(-5+i), expected_date:date(5+i), received_quantity:i===2?30:0, notes:`[DEMO] Linked to supplier ${supplierId}; sample procurement status.` }, 5+i);
  }
  for (let i=0;i<5;i++) {
    const supplier=SUPPLIERS[i%SUPPLIERS.length], name=['Bread flour','Fresh produce','Milk','Cocoa / tea base','Packaging'][i], quantity=[18,12,7,16,42][i], reorder=[8,10,8,6,12][i];
    const status=quantity<=reorder?'LOW_STOCK':i===4?'EXPIRED':'AVAILABLE';
    add('fb-inventory', `INV-${String(i+1).padStart(3,'0')} · ${name}`, status, { item_code:`INV-${String(i+1).padStart(3,'0')}`, item_name:name, category:['Ingredient','Produce','Chilled','Ingredient','Packaging'][i], quantity, unit:['kg','crate','litre','kg','piece'][i], reorder_level:reorder, supplier_code:supplier[0], expiry_date:date(i===4?-2:25+i*7) });
  }
  for (let i=0;i<3;i++) {
    const [id,name,role,responsibilities,assigned,availability]=STAFF[i];
    add('fb-staff', `${id} · ${name}`, 'ACTIVE', { staff_id:id, full_name:name, role, responsibilities, assigned_operation:assigned, availability, activity_note:`[DEMO] ${['Opened the preparation station checklist.','Counted incoming sample stock.','Logged a routine hygiene observation.'][i]}` });
  }
  for (let i=0;i<3;i++) {
    const product=goods[i%goods.length], status=['IN_PROGRESS','PLANNED','COMPLETED'][i];
    add('fb-production', `BATCH-${String(i+1).padStart(3,'0')} · ${product}`, status, { production_code:`BATCH-${String(i+1).padStart(3,'0')}`, product_code:`PRD-${String(i%goods.length+1).padStart(3,'0')}`, quantity:12+i*4, unit:'each', production_date:date(i-1), preparation_status:['In progress','Planned','Ready'][i], assigned_staff:STAFF[0][0], notes:'[DEMO] Preparation log linked to a product record.' }, i-1);
  }
  for (let i=0;i<2;i++) {
    const status=i===0?'PASSED':'CORRECTIVE_ACTION';
    add('fb-quality', `QC-${String(i+1).padStart(3,'0')} · ${i===0?'Opening hygiene check':'Cold storage follow-up'}`, status, { check_id:`QC-${String(i+1).padStart(3,'0')}`, production_code:`BATCH-${String(i+1).padStart(3,'0')}`, checklist_type:i===0?'Hygiene opening checklist':'Temperature and storage check', inspection_date:date(-i), checked_by:STAFF[2][0], hygiene_checklist:'Hand-wash station checked; sanitiser available; preparation surfaces clean; date labels reviewed.', observation:i===0?'Routine sample check passed.':'Sample cooler temperature reading requires a repeat check.', corrective_action:i===0?'No corrective action required.':'Recheck cooler, record temperature, and notify the food safety lead.', result:i===0?'Pass':'Action required' }, -i);
  }

  const opByKey=new Map(ops.map((o)=>[o.key,o]));
  for (const [key,items] of Object.entries(rows)) {
    const op=opByKey.get(key); if(!op?.schema) continue;
    if (!forceDemo && await prisma.csRecord.count({ where: { businessId: p.businessId, moduleKey: key } })) continue;
    const existing=await prisma.csRecord.aggregate({where:{businessId:p.businessId,moduleKey:key},_max:{number:true}});
    const schema=op.schema as RecordSchema;
    for(const [i,item] of items.entries()) {
      const data:Record<string,unknown>=Object.fromEntries(Object.entries(item.data).filter(([field])=>schema.fields.some((f)=>f.key===field)));
      for(const field of schema.fields) if(field.required && data[field.key]===undefined) data[field.key]=field.type==='select'?field.options?.[0]:field.type==='number'||field.type==='money'||field.type==='percent'?0:field.type==='date'?date(0):field.type==='boolean'?false:field.type==='email'?'sample@example.invalid':field.type==='phone'?'+91 55512 00001':'[DEMO] Sample placeholder';
      const clean=validateData(schema,data); const title=item.title.slice(0,160);
      const status=schema.statuses.some((s)=>s.key===item.status)?item.status:schema.statuses[0].key;
      const record=await prisma.csRecord.create({data:{
        businessId:p.businessId,moduleKey:key,number:(existing._max.number??0)+i+1,title,status,
        ownerUserId:p.ownerUserId,createdById:p.ownerUserId,updatedById:p.ownerUserId,
        dueDate:schema.dueLabel&&item.due!==undefined?new Date(Date.now()+item.due*DAY):null,
        data:clean as Prisma.InputJsonValue,searchText:searchTextFor(schema,title,clean),
      }});
      await prisma.csRecordEvent.create({data:{businessId:p.businessId,recordId:record.id,kind:'CREATED',content:`${op.label} demo record created`,actorUserId:p.ownerUserId}});
    }
  }
}
