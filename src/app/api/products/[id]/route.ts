export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser } from '@/modules/core/lib/auth';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await getOrCreateUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { name, price, imageUrl, category, active, currentStock, minStock } = body;

    // Verify product belongs to user
    const existingProduct = await prisma.product.findUnique({
      where: { id },
    });

    if (!existingProduct) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    if (existingProduct.sellerId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: {
        name: name !== undefined ? name : existingProduct.name,
        price: price !== undefined ? price : existingProduct.price,
        imageUrl: imageUrl !== undefined ? imageUrl : existingProduct.imageUrl,
        category: category !== undefined ? category : existingProduct.category,
        active: active !== undefined ? active : existingProduct.active,
        stockConfig: (currentStock !== undefined || minStock !== undefined) ? {
          upsert: {
            create: {
              currentStock: currentStock !== undefined ? Number(currentStock) : 0,
              minStock: minStock !== undefined ? Number(minStock) : 0,
            },
            update: {
              currentStock: currentStock !== undefined ? Number(currentStock) : undefined,
              minStock: minStock !== undefined ? Number(minStock) : undefined,
              alertSent: (currentStock !== undefined && minStock !== undefined && Number(currentStock) > Number(minStock)) ? false : undefined
            }
          }
        } : undefined
      },
    });

    return NextResponse.json(updatedProduct);
  } catch (error) {
    console.error('Error updating product:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get('permanent') === 'true';

    const user = await getOrCreateUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const existingProduct = await prisma.product.findUnique({
      where: { id },
    });

    if (!existingProduct) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    if (existingProduct.sellerId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (permanent) {
      // Check if product is referenced in historical orders
      const orderItemsCount = await prisma.orderItem.count({
        where: { productId: id },
      });

      if (orderItemsCount > 0) {
        // Deactivate instead to preserve historical sales data integrity
        await prisma.product.update({
          where: { id },
          data: { active: false },
        });
        return NextResponse.json({
          message: 'El producto fue desactivado para proteger el historial de ventas anteriores.',
          softDeleted: true,
        });
      }

      // Delete StockConfig first if exists, then Product
      await prisma.stockConfig.deleteMany({
        where: { productId: id },
      });

      await prisma.product.delete({
        where: { id },
      });

      return NextResponse.json({ message: 'Producto eliminado permanentemente' });
    }

    // Soft delete by marking active as false
    const deactivatedProduct = await prisma.product.update({
      where: { id },
      data: { active: false },
    });

    return NextResponse.json({ message: 'Producto desactivado', product: deactivatedProduct });
  } catch (error) {
    console.error('Error deleting product:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
