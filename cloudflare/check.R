# Asks the original R models about random homes and saves their answers for check.mjs.
suppressPackageStartupMessages({ library(jsonlite); library(rpart); library(randomForest); library(caret) })
set.seed(2027)
n <- 400
lr <- readRDS("models/linear_regression.rds"); dt <- readRDS("models/dt_classifier.rds"); rf <- readRDS("models/rf_classifier.rds")
map <- readRDS("models/city_mapping.rds"); knn <- readRDS("models/knn_model.rds"); homes <- readRDS("models/property_catalog.rds")
cities <- lr$xlevels$City
q <- data.frame(Size_in_SqFt = sample(c(50:6000, 2042, 2043, 3414, 3415, 20000), n, TRUE), BHK = sample(1:7, n, TRUE), Age_of_Property = sample(0:60, n, TRUE), City = sample(cities, n, TRUE))
q$City_Score <- as.numeric(map$city_scores[q$City])
price <- round(pmax(5, predict(lr, transform(q, City = factor(City, levels = cities)))), 2)
votes <- predict(rf, q, type = "vote", norm.votes = FALSE)
m <- data.frame(BHK = sample(1:6, n, TRUE), Size_in_SqFt = sample(300:5500, n, TRUE), Year_Built = sample(1985:2027, n, TRUE), Floor_No = sample(0:35, n, TRUE), Total_Floors = sample(1:35, n, TRUE),
                Age_of_Property = sample(0:40, n, TRUE), Nearby_Schools = sample(0:12, n, TRUE), Nearby_Hospitals = sample(0:12, n, TRUE))
x <- as.matrix(predict(knn$preprocessing, m))
prob <- predict(knn$model, x, type = "prob"); class <- as.character(predict(knn$model, x, type = "class"))
filter <- sample(c("All", cities), n, TRUE)
X <- t(knn$model$learn$X)
near <- lapply(1:150, function(i) {
  pool <- if (filter[i] == "All") seq_len(ncol(X)) else which(homes$City == filter[i])
  d <- colSums((X[, pool] - x[i, ])^2); o <- order(d)[1:6]; h <- homes[pool[o], ]
  data.frame(city = h$City, locality = gsub("_", " ", h$Locality), size = h$Size_in_SqFt, price = h$Price_in_Lakhs, amenities = h$Amenities, furnished = h$Furnished_Status, transport = h$Public_Transport_Accessibility, type = h$Property_Type,
             tier = as.character(h$Price_Category), score = round(pmax(10, pmin(99.9, 100 - sqrt(d[o]) * 16)), 1))
})
write_json(list(q = cbind(q, price = price, dt = as.character(predict(dt, q, type = "class")), rf = as.character(predict(rf, q))), votes = unname(votes[, c("Budget", "Mid-Range", "Premium")]),
                m = cbind(m, city = filter, class = class), prob = round(unname(prob) * 100, 1), near = near), commandArgs(TRUE)[1], digits = NA)
