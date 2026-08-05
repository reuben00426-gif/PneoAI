const prisma = require("./prismaClient");

async function main() {
  const automations = await prisma.automation.findMany({
    where: {
      name: "Price Inquiry",
    },
    select: {
      id: true,
      name: true,
    },
  });

  console.log("Found:", automations);

  for (const automation of automations) {
    await prisma.log.deleteMany({
      where: {
        automationId: automation.id,
      },
    });

    await prisma.executionJob.deleteMany({
      where: {
        automationId: automation.id,
      },
    });

    await prisma.automation.delete({
      where: {
        id: automation.id,
      },
    });

    console.log(`Deleted ${automation.name}`);
  }
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });