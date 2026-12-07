// Only expose fields consumed by the storefront; never publish the admin model.
const pick = (value, keys, type) => Object.fromEntries(
  keys.filter(key => Object.hasOwn(value ?? {}, key) && typeof value[key] === type &&
    (type !== 'number' || Number.isFinite(value[key]))).map(key => [key, value[key]])
);
const strings = (value, keys) => pick(value, keys, 'string');
const booleans = (value, keys) => pick(value, keys, 'boolean');
const numbers = (value, keys) => pick(value, keys, 'number');
const list = value => Array.isArray(value) ? value : [];
const stringList = value => list(value).filter(item => typeof item === 'string');

function projectProduct(item) {
  return {
    ...strings(item, ['id','name','description','image']),
    ...booleans(item, ['outOfStock','isSoldOut','isFeatured','allowAddons','isAutoApplied','isAddon']),
    ...numbers(item, ['price','promoDay']),
    ...(Array.isArray(item.proteinSelector) ? {proteinSelector:stringList(item.proteinSelector)} : {})
  };
}

export function projectPublicConfig(config) {
  const rates=config.exchangeDivisors;
  return {
    legalPages:Object.fromEntries(['privacidad','cookies','terminos','eliminar-datos'].map(key => [
      key, strings(config.legalPages?.[key], ['title','body'])
    ])),
    restaurant:strings(config.restaurant, ['name','subtitle','slogan','fullName','description','whatsapp','instagram','tiktok','location','logo','watermark','cover']),
    exchangeDivisors:{usd:Number.isFinite(rates?.usd)?rates.usd:null,bs:Number.isFinite(rates?.bs)?rates.bs:null},
    paymentMethods:list(config.paymentMethods).map(method => strings(method, ['id','name'])),
    ...numbers(config, ['deliveryCost']),
    deliveryZones:list(config.deliveryZones).map(zone => ({...strings(zone, ['id','name']),...numbers(zone, ['price'])})),
    schedule:{...strings(config.schedule, ['openingTime','closingTime','secondOpeningTime','secondClosingTime']),
      ...booleans(config.schedule, ['secondShiftEnabled'])},
    ...strings(config, ['hoursText']),
    theme:strings(config.theme, ['primary','primaryHover','accent','accentHover','danger']),
    storeStatus:{forceClose:config.storeStatus?.forceClose===true,specialClosedDates:stringList(config.storeStatus?.specialClosedDates)},
    googleReviews:{...numbers(config.googleReviews, ['rating','totalReviews']),...strings(config.googleReviews, ['url'])},
    menuData:config.menuData.filter(category=>category.isHidden!==true).map(category=>({
      ...strings(category,['category']),
      ...booleans(category,['isSpecialCategory']),
      items:category.items.filter(item=>item.isHidden!==true).map(projectProduct)
    }))
  };
}
