# Turns the trained R models into small files a browser can use.
# Run from the project root: Rscript cloudflare/export.R
suppressPackageStartupMessages({ library(jsonlite); library(rpart); library(randomForest); library(caret) })
out <- "cloudflare/dist/models"
dir.create(out, recursive = TRUE, showWarnings = FALSE)
save_json <- function(x, name) write_json(x, file.path(out, name), digits = I(17), auto_unbox = TRUE)

# --- Prices, tiers and scaling -------------------------------------------------
lr <- readRDS("models/linear_regression.rds")
b <- coef(lr)
cities <- lr$xlevels$City
city_effect <- setNames(as.numeric(ifelse(is.na(b[paste0("City", cities)]), 0, b[paste0("City", cities)])), cities)

dt <- readRDS("models/dt_classifier.rds")
inner <- dt$frame$var != "<leaf>"
# The tree only ever asks about size, so it is a list of cut points.
stopifnot(all(dt$frame$var[inner] == "Size_in_SqFt"))
rows <- cumsum(c(1, (dt$frame$ncompete + dt$frame$nsurrogate + inner)))[seq_along(inner)][inner]
stopifnot(all(dt$splits[rows, "ncat"] == -1)) # smaller homes go left
cuts <- sort(as.numeric(dt$splits[rows, "index"]))
probe <- c(cuts[1] - 1, cuts + 1e-6)
tiers <- as.character(predict(dt, data.frame(Size_in_SqFt = probe, BHK = 3, Age_of_Property = 5, City_Score = 170), type = "class"))
stopifnot(length(unique(tiers)) == 3)

map <- readRDS("models/city_mapping.rds")
knn <- readRDS("models/knn_model.rds")
save_json(list(
  price = list(base = b[["(Intercept)"]], size = b[["Size_in_SqFt"]], bhk = b[["BHK"]], age = b[["Age_of_Property"]], city = as.list(city_effect), firstCity = cities[1]),
  tree = list(cuts = cuts, tiers = tiers),
  cityScore = as.list(setNames(as.numeric(map$city_scores), names(map$city_scores))),
  defaultScore = map$default_score,
  knn = list(k = knn$best_k, mean = unname(knn$preprocessing$mean[knn$features]), sd = unname(knn$preprocessing$std[knn$features]))
), "small.json")

# --- Random forest: one list per tree. v > 0 asks about feature v; v < 0 is an answer. ---
f <- readRDS("models/rf_classifier.rds")$forest
stopifnot(identical(names(f$xlevels), c("Size_in_SqFt", "BHK", "Age_of_Property", "City_Score")), all(f$ncat == 1))
save_json(list(classes = c("Budget", "Mid-Range", "Premium"), trees = lapply(seq_len(f$ntree), function(t) {
  n <- seq_len(f$ndbigtree[t])
  leaf <- f$nodestatus[n, t] == -1
  stopifnot(all(f$treemap[n, 2, t][!leaf] == f$treemap[n, 1, t][!leaf] + 1)) # right child always follows left
  list(v = ifelse(leaf, -f$nodepred[n, t], f$bestvar[n, t]), s = ifelse(leaf, 0, f$xbestsplit[n, t]), l = ifelse(leaf, 0, f$treemap[n, 1, t] - 1))
})), "forest.json")

# --- The 200,000 homes: two-byte columns first, then one-byte columns. ----------
d <- readRDS("models/property_catalog.rds")
code <- function(x) { u <- sort(unique(x)); list(names = u, i = match(x, u) - 1L) }
text <- lapply(d[c("Locality", "Amenities", "City", "Property_Type", "Furnished_Status", "Public_Transport_Accessibility")], code)
cents <- as.integer(round(d$Price_in_Lakhs * 100))
stopifnot(max(cents) < 65536, all(abs(cents / 100 - d$Price_in_Lakhs) < 1e-9))
con <- gzfile(file.path(out, "homes.bin.gz"), "wb", compression = 9)
for (x in list(d$Size_in_SqFt, cents, text$Locality$i, text$Amenities$i)) writeBin(as.integer(x), con, size = 2, endian = "little")
for (x in list(d$BHK, d$Floor_No, d$Total_Floors, d$Age_of_Property, d$Nearby_Schools, d$Nearby_Hospitals, as.integer(d$Price_Category) - 1L,
               text$City$i, text$Property_Type$i, text$Furnished_Status$i, text$Public_Transport_Accessibility$i)) writeBin(as.raw(x), con)
close(con)
save_json(list(count = nrow(d), tiers = levels(d$Price_Category), locality = gsub("_", " ", text$Locality$names), amenities = text$Amenities$names, city = text$City$names,
               type = text$Property_Type$names, furnished = text$Furnished_Status$names, transport = text$Public_Transport_Accessibility$names), "homes.json")

# --- Dendrograms: same sample, same drawing as src/predict_dendrogram.R, for every choice on the page. ---
source("src/preprocessing.R")
data <- preprocess_data()[, c("Size_in_SqFt", "BHK", "Age_of_Property", "Price_in_Lakhs")]
set.seed(123)
distances <- dist(scale(data[sample(seq_len(nrow(data)), 2000), ]), method = "euclidean")
dir.create("cloudflare/dist/dendrograms", recursive = TRUE, showWarnings = FALSE)
for (link in c("ward", "complete", "average", "single")) {
  model <- hclust(distances, method = if (link == "ward") "ward.D2" else link)
  for (k in 2:5) {
    png(sprintf("cloudflare/dist/dendrograms/%s-%d.png", link, k), width = 1200, height = 800)
    plot(model, main = "House Hierarchical Clustering", xlab = "Houses", ylab = "Distance", sub = "", labels = FALSE)
    rect.hclust(model, k = k)
    invisible(dev.off())
  }
}
cat("cuts:", cuts, "tiers:", tiers, "\n")
