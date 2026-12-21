package places

const wikimediaFilePathBase = "https://commons.wikimedia.org/wiki/Special:FilePath/"

func commonsPhoto(file string) string {
	return wikimediaFilePathBase + file + "?width=960"
}

var placePhotosByID = map[string][]string{
	"p001": {
		commonsPhoto("War_Remnants_Museum,_Ho_Chi_Minh_City,_Vietnam_(216482029).jpg"),
		commonsPhoto("Vietnam-_War_Remnants_Museum.jpg"),
	},
	"p013": {
		commonsPhoto("Reunification_Palace,_Ho_Chi_Minh_City,_Vietnam.jpg"),
		commonsPhoto("Independence_Palace_or_Reunification_Palace_(12110613104).jpg"),
	},
	"p014": {
		commonsPhoto("Saigon_Central_Post_Office_2022.jpg"),
		commonsPhoto("Saigon_Central_Post_Office_(52681461470).jpg"),
	},
	"p015": {
		commonsPhoto("20190923_Notre-Dame_Cathedral_Basilica_of_Saigon-6.jpg"),
		commonsPhoto("Ho_Chi_MInh_CIty_-_Notre-Dame_Cathedral_Basilica_of_Saigon.jpg"),
	},
	"p017": {
		commonsPhoto("Ho_Chi_Minh_City,_Nguyen_Hue_Street,_2020-01_CN-02.jpg"),
	},
	"p021": {
		commonsPhoto("Landmark_81_in_2021.jpg"),
	},
	"p022": {
		commonsPhoto("Bitexco_Financial_Tower_(36327768594).jpg"),
		commonsPhoto("Bitexco_Financial_Tower_(9982033394).jpg"),
	},
	"p025": {
		commonsPhoto("Jade_Emperor_Pagoda_(9982068943).jpg"),
	},
}

var categoryPhotos = map[string][]string{
	"museum":         {commonsPhoto("Vietnam-_War_Remnants_Museum.jpg")},
	"landmark":       {commonsPhoto("Ho_Chi_Minh_City,_Nguyen_Hue_Street,_2020-01_CN-02.jpg")},
	"religious_site": {commonsPhoto("Jade_Emperor_Pagoda_(9982068943).jpg")},
	"market":         {commonsPhoto("Ch%E1%BB%A3_B%E1%BA%BFn_Th%C3%A0nh_-_NKS.jpg")},
	"restaurant":     {commonsPhoto("Pho_Vietnamese_noodle_soup_in_Ho_Chi_Minh_City,_Vietnam.jpg")},
	"street_food":    {commonsPhoto("B%C3%A1nh_m%C3%AC_Vi%E1%BB%87t_Anh,_Th%C3%A0nh_ph%E1%BB%91_H%E1%BB%93_Ch%C3%AD_Minh.jpg")},
	"cafe":           {commonsPhoto("Ca_Phe_Sua_Da.jpg")},
	"shopping_mall":  {commonsPhoto("Landmark_81_in_2021.jpg")},
	"nightlife":      {commonsPhoto("Bitexco_Financial_Tower_(36327768594).jpg")},
	"entertainment":  {commonsPhoto("Bitexco_Financial_Tower_(9982033394).jpg")},
	"art_culture":    {commonsPhoto("Saigon_Central_Post_Office_2022.jpg")},
	"park_nature":    {commonsPhoto("Reunification_Palace,_Ho_Chi_Minh_City,_Vietnam.jpg")},
}

func defaultPhotos(id, category string) []string {
	if urls, ok := placePhotosByID[id]; ok {
		return append([]string(nil), urls...)
	}
	if urls, ok := categoryPhotos[category]; ok {
		return append([]string(nil), urls...)
	}
	return []string{commonsPhoto("Ho_Chi_Minh_City,_Nguyen_Hue_Street,_2020-01_CN-02.jpg")}
}
