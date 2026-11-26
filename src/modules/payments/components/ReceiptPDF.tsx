import { Document, Page, Text, View, StyleSheet, Font } from '@react-pdf/renderer';

Font.register({
  family: 'Outfit',
  src: 'https://fonts.gstatic.com/s/outfit/v6/QGYyz_MVcBeNP4NjuGObqx1XmO1I4TC1C4G-EiAou6Y.woff2',
});

const s = StyleSheet.create({
  page: {
    fontFamily: 'Outfit',
    backgroundColor: '#FFF8F0',
    padding: 40,
    fontSize: 11,
    color: '#2D3436',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 30,
    paddingBottom: 20,
    borderBottom: '2px solid #FF6B35',
  },
  brand: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FF6B35',
    letterSpacing: -0.5,
  },
  brandTagline: {
    fontSize: 9,
    color: '#636E72',
    marginTop: 2,
  },
  receiptTag: {
    backgroundColor: '#FF6B35',
    color: '#FFFFFF',
    padding: '4 10',
    borderRadius: 20,
    fontSize: 10,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#636E72',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottom: '1px solid #F8F9FA',
  },
  rowLabel: { color: '#636E72', fontSize: 10 },
  rowValue: { fontWeight: 'bold', color: '#2D3436', fontSize: 10 },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 4,
    marginBottom: 2,
    backgroundColor: '#FFFFFF',
  },
  itemName: { flex: 1, color: '#2D3436', fontSize: 10 },
  itemQty: { color: '#636E72', fontSize: 10, width: 40, textAlign: 'center' },
  itemTotal: { fontWeight: 'bold', color: '#2D3436', fontSize: 10, width: 80, textAlign: 'right' },
  totalBox: {
    backgroundColor: '#FF6B35',
    padding: '12 16',
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  totalLabel: { color: '#FFFFFF', fontSize: 12, fontWeight: 'bold' },
  totalAmount: { color: '#FFFFFF', fontSize: 18, fontWeight: 'bold' },
  statusPill: {
    backgroundColor: '#E6F8F4',
    color: '#00B894',
    padding: '3 8',
    borderRadius: 12,
    fontSize: 9,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  footer: {
    marginTop: 30,
    paddingTop: 16,
    borderTop: '1px solid #F0F0F0',
    textAlign: 'center',
    color: '#B2BEC3',
    fontSize: 8,
  },
});

export interface ReceiptData {
  orderId: string;
  paymentId: string;
  createdAt: string;
  clientName: string;
  clientEmail: string;
  sellerName: string;
  address?: string;
  items: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }>;
  total: number;
  paymentStatus: string;
  mpPaymentId?: string | null;
}

const formatARS = (n: number) =>
  n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ReceiptPDF({ data }: { data: ReceiptData }) {
  const date = new Date(data.createdAt).toLocaleDateString('es-AR', {
    day: '2-digit', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

  return (
    <Document title={`Comprobante-${data.orderId.slice(-8).toUpperCase()}`} author="Recadito">
      <Page size="A4" style={s.page}>

        {/* Header */}
        <View style={s.header}>
          <View>
            <Text style={s.brand}>Recadito</Text>
            <Text style={s.brandTagline}>Pedidos · Delivery · Recompensas</Text>
          </View>
          <Text style={s.receiptTag}>Comprobante de Pago</Text>
        </View>

        {/* Info del pedido */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Detalle del pedido</Text>
          <View style={s.row}>
            <Text style={s.rowLabel}>N° de Pedido</Text>
            <Text style={s.rowValue}>#{data.orderId.slice(-8).toUpperCase()}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.rowLabel}>Fecha y Hora</Text>
            <Text style={s.rowValue}>{date}</Text>
          </View>
          {data.mpPaymentId && (
            <View style={s.row}>
              <Text style={s.rowLabel}>ID MercadoPago</Text>
              <Text style={s.rowValue}>{data.mpPaymentId}</Text>
            </View>
          )}
          <View style={s.row}>
            <Text style={s.rowLabel}>Estado del Pago</Text>
            <Text style={s.statusPill}>✓ {data.paymentStatus}</Text>
          </View>
        </View>

        {/* Cliente */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Cliente</Text>
          <View style={s.row}>
            <Text style={s.rowLabel}>Nombre</Text>
            <Text style={s.rowValue}>{data.clientName || '—'}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.rowLabel}>Email</Text>
            <Text style={s.rowValue}>{data.clientEmail}</Text>
          </View>
          {data.address && (
            <View style={s.row}>
              <Text style={s.rowLabel}>Dirección de entrega</Text>
              <Text style={s.rowValue}>{data.address}</Text>
            </View>
          )}
        </View>

        {/* Items */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Productos</Text>
          <View style={{ ...s.itemRow, backgroundColor: '#FF6B35' }}>
            <Text style={{ ...s.itemName, color: '#FFFFFF', fontWeight: 'bold' }}>Producto</Text>
            <Text style={{ ...s.itemQty, color: '#FFFFFF', fontWeight: 'bold' }}>Cant.</Text>
            <Text style={{ ...s.itemTotal, color: '#FFFFFF', fontWeight: 'bold' }}>Subtotal</Text>
          </View>
          {data.items.map((item, idx) => (
            <View key={idx} style={{ ...s.itemRow, backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#FFF8F0' }}>
              <Text style={s.itemName}>{item.name}</Text>
              <Text style={s.itemQty}>x{item.quantity}</Text>
              <Text style={s.itemTotal}>${formatARS(item.subtotal)}</Text>
            </View>
          ))}
        </View>

        {/* Total */}
        <View style={s.totalBox}>
          <Text style={s.totalLabel}>TOTAL ABONADO</Text>
          <Text style={s.totalAmount}>${formatARS(data.total)} ARS</Text>
        </View>

        {/* Footer */}
        <Text style={s.footer}>
          Este documento es un comprobante válido de tu compra en Recadito.{'\n'}
          Vendedor: {data.sellerName} · Generado el {new Date().toLocaleDateString('es-AR')}
        </Text>

      </Page>
    </Document>
  );
}
