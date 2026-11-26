export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser, setUserRole } from '@/modules/core/lib/auth';
import { Role } from '@prisma/client';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const search = searchParams.get('search');
    const includeInactive = searchParams.get('includeInactive') === 'true';

    const whereClause: any = {};
    if (!includeInactive) {
      whereClause.active = true;
    }

    if (category && category !== 'all') {
      whereClause.category = category;
    }

    if (search) {
      whereClause.name = {
        contains: search,
        mode: 'insensitive',
      };
    }

    const products = await prisma.product.findMany({
      where: whereClause,
      include: {
        stockConfig: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(products);
  } catch (error) {
    console.error('Error fetching products:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Ensure user has SELLER or ADMIN role when they start creating products
    if (user.role !== Role.SELLER && user.role !== Role.ADMIN) {
      await setUserRole(user.id, Role.SELLER);
    }

    const body = await request.json();

    if (Array.isArray(body)) {
      // Bulk import products
      const validProducts = body
        .filter((item: any) => item.name && !isNaN(Number(item.price)))
        .map((item: any) => ({
          name: item.name,
          price: Number(item.price),
          imageUrl: item.imageUrl || null,
          category: item.category || null,
          sellerId: user.id,
        }));

      if (validProducts.length === 0) {
        return NextResponse.json({ error: 'No valid products found in import' }, { status: 400 });
      }

      const createdCount = await prisma.product.createMany({
        data: validProducts,
      });

      return NextResponse.json({ message: 'Products imported successfully', ...createdCount }, { status: 201 });
    } else {
      // Single product creation
      const { name, price, imageUrl, category, currentStock, minStock } = body;

      if (!name || typeof price !== 'number') {
        return NextResponse.json({ error: 'Missing name or valid price' }, { status: 400 });
      }

      const product = await prisma.product.create({
        data: {
          name,
          price,
          imageUrl: imageUrl || null,
          category: category || null,
          sellerId: user.id,
          stockConfig: (currentStock !== undefined || minStock !== undefined) ? {
            create: {
              currentStock: currentStock !== undefined ? Number(currentStock) : 0,
              minStock: minStock !== undefined ? Number(minStock) : 0,
            }
          } : undefined
        },
      });

      return NextResponse.json(product, { status: 201 });
    }
  } catch (error) {
    console.error('Error creating product:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
