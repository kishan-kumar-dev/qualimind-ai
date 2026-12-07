-- CreateTable
CREATE TABLE `ModelConfiguration` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `provider` VARCHAR(191) NOT NULL DEFAULT 'GEMINI',
    `modelId` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `temperature` DOUBLE NOT NULL DEFAULT 0.2,
    `maxOutputTokens` INTEGER NOT NULL DEFAULT 4096,
    `systemPrompt` LONGTEXT NULL,
    `settings` JSON NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT false,
    `organizationId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ModelConfiguration_organizationId_isActive_idx`(`organizationId`, `isActive`),
    INDEX `ModelConfiguration_organizationId_modelId_idx`(`organizationId`, `modelId`),
    UNIQUE INDEX `ModelConfiguration_organizationId_name_version_key`(`organizationId`, `name`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReferenceDataset` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` LONGTEXT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `organizationId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ReferenceDataset_organizationId_isActive_idx`(`organizationId`, `isActive`),
    UNIQUE INDEX `ReferenceDataset_organizationId_name_version_key`(`organizationId`, `name`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReferenceScenario` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` LONGTEXT NULL,
    `conversation` JSON NOT NULL,
    `expectedScore` DOUBLE NOT NULL,
    `expectedPassed` BOOLEAN NOT NULL,
    `expectedCriteria` JSON NOT NULL,
    `expectedPolicyViolations` JSON NOT NULL,
    `notes` LONGTEXT NULL,
    `datasetId` VARCHAR(191) NOT NULL,
    `organizationId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ReferenceScenario_organizationId_idx`(`organizationId`),
    INDEX `ReferenceScenario_datasetId_idx`(`datasetId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RegressionRun` (
    `id` VARCHAR(191) NOT NULL,
    `status` ENUM('QUEUED', 'RUNNING', 'PASSED', 'FAILED', 'ERROR', 'CANCELLED') NOT NULL DEFAULT 'QUEUED',
    `modelId` VARCHAR(191) NOT NULL,
    `datasetId` VARCHAR(191) NOT NULL,
    `modelConfigurationId` VARCHAR(191) NOT NULL,
    `totalScenarios` INTEGER NOT NULL DEFAULT 0,
    `completedScenarios` INTEGER NOT NULL DEFAULT 0,
    `failedScenarios` INTEGER NOT NULL DEFAULT 0,
    `accuracy` DOUBLE NULL,
    `precision` DOUBLE NULL,
    `recall` DOUBLE NULL,
    `averageScoreDeviation` DOUBLE NULL,
    `agreementRate` DOUBLE NULL,
    `truePositives` INTEGER NOT NULL DEFAULT 0,
    `falsePositives` INTEGER NOT NULL DEFAULT 0,
    `trueNegatives` INTEGER NOT NULL DEFAULT 0,
    `falseNegatives` INTEGER NOT NULL DEFAULT 0,
    `passedGate` BOOLEAN NOT NULL DEFAULT false,
    `thresholds` JSON NOT NULL,
    `inputTokens` INTEGER NOT NULL DEFAULT 0,
    `outputTokens` INTEGER NOT NULL DEFAULT 0,
    `estimatedCostUsd` DOUBLE NULL,
    `latencyMs` INTEGER NOT NULL DEFAULT 0,
    `errorMessage` LONGTEXT NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `organizationId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `RegressionRun_organizationId_createdAt_idx`(`organizationId`, `createdAt`),
    INDEX `RegressionRun_organizationId_status_idx`(`organizationId`, `status`),
    INDEX `RegressionRun_datasetId_idx`(`datasetId`),
    INDEX `RegressionRun_modelConfigurationId_idx`(`modelConfigurationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RegressionResult` (
    `id` VARCHAR(191) NOT NULL,
    `runId` VARCHAR(191) NOT NULL,
    `scenarioId` VARCHAR(191) NOT NULL,
    `organizationId` VARCHAR(191) NOT NULL,
    `expectedScore` DOUBLE NOT NULL,
    `expectedPassed` BOOLEAN NOT NULL,
    `actualScore` DOUBLE NULL,
    `actualPassed` BOOLEAN NULL,
    `scoreDeviation` DOUBLE NULL,
    `classification` ENUM('TRUE_POSITIVE', 'FALSE_POSITIVE', 'TRUE_NEGATIVE', 'FALSE_NEGATIVE') NULL,
    `latencyMs` INTEGER NOT NULL DEFAULT 0,
    `inputTokens` INTEGER NOT NULL DEFAULT 0,
    `outputTokens` INTEGER NOT NULL DEFAULT 0,
    `actualCriteria` JSON NULL,
    `details` JSON NULL,
    `errorMessage` LONGTEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `RegressionResult_organizationId_idx`(`organizationId`),
    INDEX `RegressionResult_runId_idx`(`runId`),
    INDEX `RegressionResult_scenarioId_idx`(`scenarioId`),
    UNIQUE INDEX `RegressionResult_runId_scenarioId_key`(`runId`, `scenarioId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ModelPromotion` (
    `id` VARCHAR(191) NOT NULL,
    `organizationId` VARCHAR(191) NOT NULL,
    `modelConfigurationId` VARCHAR(191) NOT NULL,
    `regressionRunId` VARCHAR(191) NOT NULL,
    `promotedById` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'BLOCKED', 'ROLLED_BACK') NOT NULL DEFAULT 'PENDING',
    `notes` LONGTEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ModelPromotion_regressionRunId_key`(`regressionRunId`),
    INDEX `ModelPromotion_organizationId_status_idx`(`organizationId`, `status`),
    INDEX `ModelPromotion_modelConfigurationId_idx`(`modelConfigurationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ModelConfiguration` ADD CONSTRAINT `ModelConfiguration_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReferenceDataset` ADD CONSTRAINT `ReferenceDataset_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReferenceScenario` ADD CONSTRAINT `ReferenceScenario_datasetId_fkey` FOREIGN KEY (`datasetId`) REFERENCES `ReferenceDataset`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RegressionRun` ADD CONSTRAINT `RegressionRun_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RegressionRun` ADD CONSTRAINT `RegressionRun_datasetId_fkey` FOREIGN KEY (`datasetId`) REFERENCES `ReferenceDataset`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RegressionRun` ADD CONSTRAINT `RegressionRun_modelConfigurationId_fkey` FOREIGN KEY (`modelConfigurationId`) REFERENCES `ModelConfiguration`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RegressionRun` ADD CONSTRAINT `RegressionRun_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RegressionResult` ADD CONSTRAINT `RegressionResult_runId_fkey` FOREIGN KEY (`runId`) REFERENCES `RegressionRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RegressionResult` ADD CONSTRAINT `RegressionResult_scenarioId_fkey` FOREIGN KEY (`scenarioId`) REFERENCES `ReferenceScenario`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ModelPromotion` ADD CONSTRAINT `ModelPromotion_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ModelPromotion` ADD CONSTRAINT `ModelPromotion_modelConfigurationId_fkey` FOREIGN KEY (`modelConfigurationId`) REFERENCES `ModelConfiguration`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ModelPromotion` ADD CONSTRAINT `ModelPromotion_regressionRunId_fkey` FOREIGN KEY (`regressionRunId`) REFERENCES `RegressionRun`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ModelPromotion` ADD CONSTRAINT `ModelPromotion_promotedById_fkey` FOREIGN KEY (`promotedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
